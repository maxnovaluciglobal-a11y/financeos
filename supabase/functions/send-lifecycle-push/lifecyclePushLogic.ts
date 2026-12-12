// supabase/functions/send-lifecycle-push/lifecyclePushLogic.ts
// Aviso push de regreso a los 17 días sin abrir la app (decisión de Walter del
// 12-dic-2026; el correo de regreso va el día 14). La base decide a quién y a qué
// dispositivos (lifecycle_pushes_due, migraciones 20261212150000 y 20261212160000:
// primer movimiento y último uso hace 17 a 20 días, respeta la
// baja de esos correos, 5 dispositivos por cuenta); acá solo se manda.
//
// Idempotencia: cada cuenta se RECLAMA antes de mandar (lifecycle_push_claim) y
// se SUELTA si el aviso no llegó a ningún dispositivo, así se reintenta al día
// siguiente mientras siga en la ventana de 17 a 20 días.
// Resultado por dispositivo con push_subscriptions_record: 2xx vuelve a 0 los
// fallos, 404/410 borra la suscripción. Otros errores no suman fallos (no hay
// prueba de que el dispositivo esté roto; invest-alerts-check es quien los cuenta).
//
// Texto fijo, sin montos ni movimientos. El service worker (public/push-sw.js)
// lo arma en el idioma del navegador con i18n.key = 'comeback'; `body` es el
// respaldo en el idioma de la cuenta. lifecyclePushLogic.test.ts verifica que
// los dos textos sean iguales.
import { normalizeLang, type EmailLang } from "../_shared/emailLang.ts";

export const STEP = "comeback_14";
export const SEND_BUDGET_MS = 40000; // contado desde el primer envío; lo que falte queda para mañana

export const COMEBACK_TEXT: Record<EmailLang, string> = {
  es: "Hace unas semanas que no abres moyiq. Ponerte al día con tus movimientos toma unos minutos.",
  en: "It has been a few weeks since you opened moyiq. Catching up on your transactions takes a few minutes.",
  pt: "Faz algumas semanas que você não abre o moyiq. Atualizar suas movimentações leva poucos minutos.",
  de: "Sie haben moyiq seit einigen Wochen nicht geöffnet. Ihre Buchungen nachzutragen dauert nur wenige Minuten.",
};

export interface DueRow {
  user_id: string; lang?: string | null; step: string;
  sub_id: string; endpoint: string; p256dh: string; auth: string;
}
export interface PushConfig { supabaseUrl: string; serviceRole: string }
export type SendPush = (sub: { endpoint: string; p256dh: string; auth: string }, payload: unknown) => Promise<Response>;

export interface PushRunResult {
  accounts: number; devices: number; dryRun: boolean;
  sent: number;      // cuentas con al menos un dispositivo que recibió el aviso
  undelivered: number; // cuentas reclamadas sin ninguna entrega (se soltaron)
  skipped: number;   // otro proceso ya las había reclamado
  deferred: number;  // sin tiempo en esta corrida (quedan para mañana)
  delivered: number; gone: number; failed: number; // por dispositivo
}

export function comebackPayload(lang: string | null | undefined) {
  const l = normalizeLang(lang) ?? "es";
  return { title: "moyiq", body: COMEBACK_TEXT[l], i18n: { key: "comeback" }, url: "/app/", tag: "comeback" };
}

/** Agrupa las filas por cuenta, en el orden en que vienen. */
export function groupByAccount(rows: DueRow[]): Map<string, DueRow[]> {
  const out = new Map<string, DueRow[]>();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.user_id || r.step !== STEP || !r.endpoint) continue;
    const list = out.get(r.user_id) ?? [];
    list.push(r);
    out.set(r.user_id, list);
  }
  return out;
}

function headers(config: PushConfig) {
  return { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}`, "Content-Type": "application/json" };
}

async function rpc<T>(name: string, body: unknown, config: PushConfig, fetchImpl: typeof fetch): Promise<T> {
  const res = await fetchImpl(`${config.supabaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: headers(config), body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`rpc_${name}_${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function runLifecyclePush(
  config: PushConfig,
  { sendPush, dryRun = false, now = Date.now(), fetchImpl = fetch, clock = Date.now }:
    { sendPush: SendPush; dryRun?: boolean; now?: number; fetchImpl?: typeof fetch; clock?: () => number },
): Promise<PushRunResult> {
  const rows = await rpc<DueRow[]>("lifecycle_pushes_due", { p_now: new Date(now).toISOString() }, config, fetchImpl);
  const byAccount = groupByAccount(rows ?? []);
  const res: PushRunResult = {
    accounts: byAccount.size, devices: [...byAccount.values()].reduce((n, l) => n + l.length, 0), dryRun,
    sent: 0, undelivered: 0, skipped: 0, deferred: 0, delivered: 0, gone: 0, failed: 0,
  };
  if (dryRun) return res;

  const ok: string[] = [], gone: string[] = [];
  let started: number | null = null;
  for (const [userId, subs] of byAccount) {
    if (started !== null && clock() - started > SEND_BUDGET_MS) { res.deferred++; continue; }
    const id = await rpc<string | null>("lifecycle_push_claim", { p_user_id: userId, p_step: STEP }, config, fetchImpl);
    if (!id) { res.skipped++; continue; }
    if (started === null) started = clock();
    const payload = comebackPayload(subs[0].lang);
    let any = false;
    for (const s of subs) {
      let status = 0;
      try { status = (await sendPush({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, payload)).status; } catch { status = 0; }
      if (status >= 200 && status < 300) { any = true; res.delivered++; ok.push(s.sub_id); }
      else if (status === 404 || status === 410) { res.gone++; gone.push(s.sub_id); }
      else res.failed++;
    }
    if (any) { res.sent++; continue; }
    res.undelivered++;
    await rpc("lifecycle_push_release", { p_user_id: userId, p_step: STEP }, config, fetchImpl);
  }
  if (ok.length || gone.length) {
    await rpc("push_subscriptions_record", { p_ok: ok, p_failed: [], p_gone: gone, p_at: new Date(now).toISOString() }, config, fetchImpl);
  }
  return res;
}

/** Corrida con problemas del sistema: había a quién mandar y no llegó nada (p. ej. la clave VAPID). */
export function runFailed(r: PushRunResult): boolean {
  return !r.dryRun && r.failed > 0 && r.delivered === 0;
}
