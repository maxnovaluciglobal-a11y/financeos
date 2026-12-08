// Lógica del webhook de RevenueCat (compra de Pro en la App Store), separada de
// index.ts para poder testearla con vitest (index.ts lee Deno.env).
//
// Modelo: el mismo que Stripe. Pro = una licencia activa en `licenses` atada a
// la cuenta en `user_entitlements` (attach_license_to_account). Se reutilizan
// las RPC que ya usa stripe-webhook, sin migración nueva:
//   issue_license(p_key, 'pro', p_email, null, null, p_subscription, p_expires_at)
//   extend_license_expiry(p_subscription, p_expires_at)   (solo hacia adelante)
//   revoke_license_by_subscription(p_subscription_id)     (reembolso)
//   attach_license_to_account(p_user_id, p_key)
//
// Referencia de la suscripción (columna licenses.stripe_subscription_id, única):
//   "rc:<uid de la cuenta>:<original_transaction_id>"
// El prefijo "rc:" la separa de las de Stripe ("sub_…"); el uid hace que una
// transferencia a otra cuenta (TRANSFER) tenga su propia licencia.
//
// Clave de la licencia: determinista, HMAC-SHA256(REVENUECAT_LICENSE_SECRET, ref)
// en hexadecimal (64 caracteres, la forma "cliente" que fnos_resolve_hash acepta
// tal cual, igual que la licencia de la prueba sin tarjeta). Así cada renovación
// puede volver a atar la misma licencia a la cuenta aunque la persona haya
// borrado el entitlement, sin guardar la clave en ningún lado. El secreto no se
// rota: si cambia, las licencias ya emitidas se siguen extendiendo por ref, pero
// no se pueden volver a atar.
//
// Eventos (https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields):
//   INITIAL_PURCHASE, RENEWAL, UNCANCELLATION, PRODUCT_CHANGE,
//   SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT, NON_RENEWING_PURCHASE
//       → emitir o extender hasta expiration_at_ms y atar a la cuenta.
//   CANCELLATION con cancel_reason CUSTOMER_SUPPORT (reembolso de Apple)
//       → revocar ya (como charge.refunded de Stripe).
//   CANCELLATION (otra causa), EXPIRATION, BILLING_ISSUE
//       → nada: el acceso vence solo en expires_at (como Stripe).
//   TRANSFER → revoca en las cuentas de origen y emite en las de destino (si
//       el evento trae expiration_at_ms y original_transaction_id).
//   TEST y el resto → 200 sin cambios.
//
// Respuestas: 401 sin autorización válida; 500 si falló una llamada a Supabase
// (RevenueCat reintenta); 200 en todo lo demás, también lo que se ignora.

import { secretEquals } from "../_shared/secretEquals.ts";

export interface RcConfig {
  supabaseUrl: string;
  serviceRole: string;
  licenseSecret: string;
  entitlementId: string; // "pro"
  allowSandbox: boolean;
  fetchImpl?: typeof fetch;
}

export type RcResult = { status: number; body: Record<string, unknown> };

export const GRANT_EVENTS = [
  "INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE",
  "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT", "NON_RENEWING_PURCHASE",
] as const;
export const NOOP_EVENTS = ["CANCELLATION", "EXPIRATION", "BILLING_ISSUE", "SUBSCRIBER_ALIAS", "TEST"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Authorization: el valor configurado en RevenueCat, con o sin "Bearer ". */
export function isAuthorized(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret || typeof header !== "string") return false;
  const h = header.trim();
  const value = /^bearer\s+/i.test(h) ? h.replace(/^bearer\s+/i, "") : h;
  return secretEquals(value, secret);
}

/** Id de la cuenta de Supabase del evento: el primer UUID entre app_user_id, original_app_user_id y aliases. */
export function accountIdOf(event: any): string | null {
  const candidates = [event?.app_user_id, event?.original_app_user_id, ...(Array.isArray(event?.aliases) ? event.aliases : [])];
  for (const c of candidates) if (typeof c === "string" && UUID_RE.test(c)) return c.toLowerCase();
  return null;
}

export function subscriptionRef(userId: string, originalTransactionId: string): string {
  return `rc:${userId.toLowerCase()}:${originalTransactionId}`;
}

/** Clave determinista de la licencia: HMAC-SHA256(secreto, ref) en hex. */
export async function licenseKeyFor(ref: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(ref));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function expiresIso(event: any): string | null {
  const ms = Number(event?.expiration_at_ms);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

export function isRefund(event: any): boolean {
  return event?.type === "CANCELLATION" && event?.cancel_reason === "CUSTOMER_SUPPORT";
}

export function hasEntitlement(event: any, id: string): boolean {
  const ids = Array.isArray(event?.entitlement_ids) ? event.entitlement_ids : (event?.entitlement_id ? [event.entitlement_id] : []);
  return ids.includes(id);
}

function headers(config: RcConfig): Record<string, string> {
  return { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}`, "Content-Type": "application/json" };
}

async function rpc(config: RcConfig, name: string, body: Record<string, unknown>): Promise<any> {
  const f = config.fetchImpl ?? fetch;
  const res = await f(`${config.supabaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: headers(config), body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${name} failed: ${res.status}`);
  const text = await res.text().catch(() => "");
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

export async function findLicenseByRef(ref: string, config: RcConfig): Promise<{ status: string | null } | null> {
  const f = config.fetchImpl ?? fetch;
  const res = await f(`${config.supabaseUrl}/rest/v1/licenses?stripe_subscription_id=eq.${encodeURIComponent(ref)}&select=status&limit=1`,
    { headers: { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}` } });
  if (!res.ok) throw new Error(`license lookup failed: ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows) && rows.length ? { status: rows[0]?.status ?? null } : null;
}

// Correo de la cuenta (como el de Stripe: el CRM marca al contacto como pago).
// Best-effort: sin correo la licencia se emite igual.
export async function accountEmail(userId: string, config: RcConfig): Promise<string | null> {
  try {
    const f = config.fetchImpl ?? fetch;
    const res = await f(`${config.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { headers: headers(config) });
    if (!res.ok) return null;
    const u = await res.json();
    return typeof u?.email === "string" && u.email ? u.email.trim().toLowerCase() : null;
  } catch { return null; }
}

/** Emite o extiende la licencia de (cuenta, transacción) y la ata a la cuenta. */
export async function grant(userId: string, otid: string, expiresAt: string, config: RcConfig): Promise<Record<string, unknown>> {
  const ref = subscriptionRef(userId, otid);
  const key = await licenseKeyFor(ref, config.licenseSecret);
  const existing = await findLicenseByRef(ref, config);
  if (!existing) {
    const email = await accountEmail(userId, config);
    await rpc(config, "issue_license", {
      p_key: key, p_plan: "pro", p_email: email, p_session: null, p_payment_intent: null,
      p_subscription: ref, p_expires_at: expiresAt,
    });
  } else {
    if (existing.status === "revoked") return { ref, action: "skipped_revoked" };
    await rpc(config, "extend_license_expiry", { p_subscription: ref, p_expires_at: expiresAt });
  }
  const attach = await rpc(config, "attach_license_to_account", { p_user_id: userId, p_key: key });
  return { ref, action: existing ? "extended" : "issued", attach: attach?.ok === true ? "ok" : (attach?.error ?? "unknown") };
}

export async function revoke(userId: string, otid: string, config: RcConfig): Promise<Record<string, unknown>> {
  const ref = subscriptionRef(userId, otid);
  const r = await rpc(config, "revoke_license_by_subscription", { p_subscription_id: ref });
  return { ref, action: "revoked", revoked: r?.revoked ?? 0 };
}

export async function handleRevenueCatEvent(payload: any, config: RcConfig): Promise<RcResult> {
  const event = payload?.event;
  const type = typeof event?.type === "string" ? event.type : "";
  if (!event || !type) return { status: 200, body: { received: true, ignored: "no_event" } };
  if (event.environment === "SANDBOX" && !config.allowSandbox) return { status: 200, body: { received: true, ignored: "sandbox" } };
  if (event.store && event.store !== "APP_STORE") return { status: 200, body: { received: true, ignored: "other_store" } };

  try {
    if (type === "TRANSFER") {
      const otid = typeof event.original_transaction_id === "string" ? event.original_transaction_id : null;
      const exp = expiresIso(event);
      if (!otid) return { status: 200, body: { received: true, ignored: "transfer_without_transaction" } };
      const pick = (list: unknown) => (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string" && UUID_RE.test(x));
      const results: Record<string, unknown>[] = [];
      for (const from of pick(event.transferred_from)) results.push(await revoke(from, otid, config));
      if (exp && Date.parse(exp) > Date.now()) {
        for (const to of pick(event.transferred_to)) results.push(await grant(to, otid, exp, config));
      }
      return { status: 200, body: { received: true, type, results } };
    }

    if ((GRANT_EVENTS as readonly string[]).includes(type)) {
      const userId = accountIdOf(event);
      if (!userId) return { status: 200, body: { received: true, ignored: "no_account_id" } };
      if (!hasEntitlement(event, config.entitlementId)) return { status: 200, body: { received: true, ignored: "other_entitlement" } };
      const otid = event.original_transaction_id || event.transaction_id;
      const exp = expiresIso(event);
      if (typeof otid !== "string" || !otid || !exp) return { status: 200, body: { received: true, ignored: "missing_transaction_or_expiry" } };
      return { status: 200, body: { received: true, type, ...(await grant(userId, otid, exp, config)) } };
    }

    if (isRefund(event)) {
      const userId = accountIdOf(event);
      const otid = event.original_transaction_id || event.transaction_id;
      if (!userId || typeof otid !== "string" || !otid) return { status: 200, body: { received: true, ignored: "refund_without_ids" } };
      return { status: 200, body: { received: true, type, ...(await revoke(userId, otid, config)) } };
    }

    return { status: 200, body: { received: true, type, action: "none" } };
  } catch (err) {
    console.error(`revenuecat-webhook: ${type} falló`, err instanceof Error ? err.message : err);
    return { status: 500, body: { error: "supabase_failed" } };
  }
}
