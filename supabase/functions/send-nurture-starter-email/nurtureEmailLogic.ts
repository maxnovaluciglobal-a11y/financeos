// supabase/functions/send-nurture-starter-email/nurtureEmailLogic.ts
//
// Lógica pura de la secuencia de 3 emails de nurture para quien elige
// "Starter" (cuenta gratis, sin clave) — pedido explícito de Walter,
// 14-sep-2026, calcado del patrón de send-nurture-diagnostico-email/. La
// diferencia de fondo con esa secuencia: quien recibe esto YA ES usuario
// Starter con cuenta activa, no un lead que "podría" registrarse. El
// objetivo es activación (que use Inicio/Movimientos/Presupuestos con
// datos reales) y, en el email 3, upsell a Pro — nunca "crea tu cuenta".
//
// Separada de index.ts por el mismo motivo que en send-nurture-diagnostico-
// email/: index.ts lee Deno.env.get() a nivel de módulo y no se puede
// importar desde Node/vitest.
//
// Remitente: mismo "moyiq <hola@moyiq.app>" ya verificado en Resend para
// nurture — no hace falta configurar nada nuevo ahí (ver reporte de la
// sesión del 13-sep que armó send-nurture-diagnostico-email).
//
// consent_marketing: starter_leads no tenía esta columna — el signup de
// Starter no pide opt-in explícito de marketing hoy, a diferencia del
// formulario de Diagnóstico Exprés. Se agregó consent_marketing boolean not
// null default true en la migración 20260918000500 (ver esa migración para
// el razonamiento completo). El filtro de elegibilidad de acá exige
// consent_marketing = true, igual que diagnóstico — hoy es un no-op porque
// todos entran en true por default, pero deja el gate simétrico y listo
// para un futuro checkbox de opt-in sin tocar este archivo.
//
// Idioma (09-oct-2026): el copy de los 4 idiomas vive en nurtureTemplates.ts
// y se elige por starter_leads.lang (pickLang, fallback español). Ver
// supabase/migrations/20261009000000_leads_lang.sql.
//
// Doble opt-in (10-oct-2026, § 7 Abs. 2 UWG / RGPD art. 7): los emails 2 y 3
// son marketing y solo salen a filas con consent_marketing = true Y
// consent_confirmed_at no nulo (la persona hizo clic en el enlace del correo
// de send-optin-confirmation). El email 1 (welcome) es de servicio: ayuda a
// usar la cuenta recién creada, sin publicidad — sale siempre. Filas viejas
// con consent_marketing = true heredado del default (sin casilla) no tienen
// consent_confirmed_at: dejan de recibir marketing. Ver
// supabase/migrations/20261010010000_marketing_double_optin.sql.

import { welcomeGate, releaseWelcome } from "../_shared/welcomeGuard.ts";
import { type EmailLang, pickLang as pickFromCandidates } from "../_shared/emailLang.ts";
import { STARTER_TEMPLATES, UNSUBSCRIBE_LABEL } from "./nurtureTemplates.ts";
import { COMPANY_POSTAL_HTML, listUnsubscribeHeaders } from "../_shared/marketingEmail.ts";
import { SUPPORT_REPLY_TO } from "../_shared/emailSender.ts";
import { emailLayout } from "../_shared/emailLayout.ts";
import { htmlToText } from "../_shared/emailText.ts";

export type NurtureMode = "welcome" | "day2" | "day5";
export const NURTURE_MODES: NurtureMode[] = ["welcome", "day2", "day5"];

export interface StarterLead {
  email1_sent_at?: string | null;
  unsubscribed_at?: string | null;
  id: string;
  email: string;
  // Idioma del lead (migración 20261009000000_leads_lang.sql). Opcional: antes
  // de esa migración la columna no existe y el campo simplemente no viene.
  lang?: string | null;
}

export interface NurtureEmailConfig {
  supabaseUrl: string;
  serviceRole: string;
  resendApiKey?: string;
  fromEmail: string; // "moyiq <hola@moyiq.app>"
  cronSecret?: string;
  landingUrl: string; // "https://moyiq.app" — para armar el link de unsubscribe
}

// Idioma de la plantilla: el lang del lead si es es/en/pt/de, si no español
// (null, columna inexistente, 'fr', basura).
export function pickLang(lang: unknown): EmailLang {
  return pickFromCandidates(lang);
}

export function unsubscribeUrl(config: NurtureEmailConfig, leadId: string): string {
  // t=starter selecciona el RPC unsubscribe_starter_lead en unsubscribe.html
  // (ver financeos-landing/unsubscribe.html, actualizado en esta misma tarea
  // para aceptar ambas tablas).
  return `${config.landingUrl.replace(/\/$/, "")}/unsubscribe.html?id=${encodeURIComponent(leadId)}&t=starter`;
}

function wrapHtml(bodyHtml: string, unsubUrl: string, lang: EmailLang = "es", preheader?: string): string {
  return emailLayout({
    lang,
    bodyHtml,
    preheader,
    footerHtml: `moyiq · ${COMPANY_POSTAL_HTML}.
        <a href="${unsubUrl}">${UNSUBSCRIBE_LABEL[lang]}</a>.`,
  });
}

export interface RenderedEmail {
  subject: string;
  html: string;
  // Parte de texto plano, derivada del HTML (_shared/emailText.ts).
  text?: string;
  headers?: Record<string, string>;
}

export function renderEmail(mode: NurtureMode, lead: StarterLead, config: NurtureEmailConfig): RenderedEmail {
  const lang = pickLang(lead.lang);
  const copy = STARTER_TEMPLATES[lang][mode];
  const html = wrapHtml(copy.body, unsubscribeUrl(config, lead.id), lang, copy.preheader);
  return {
    subject: copy.subject,
    html,
    text: htmlToText(html),
    headers: listUnsubscribeHeaders(config.supabaseUrl, "starter", lead.id),
  };
}

// --- Envío con reintento (mismo patrón que send-nurture-diagnostico-email) --

export async function sendViaResend(
  to: string,
  rendered: RenderedEmail,
  config: NurtureEmailConfig,
): Promise<{ ok: boolean; error?: string }> {
  if (!config.resendApiKey) return { ok: false, error: "resend_not_configured" };

  const body = { from: config.fromEmail, to, reply_to: SUPPORT_REPLY_TO, subject: rendered.subject, html: rendered.html, text: rendered.text ?? htmlToText(rendered.html), ...(rendered.headers ? { headers: rendered.headers } : {}) };
  const attempt = () =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  let res = await attempt();
  if (!res.ok) {
    console.warn(`send-nurture-starter-email: intento 1 falló (${res.status}) — reintentando`);
    res = await attempt();
  }
  if (!res.ok) {
    const text = await res.text();
    console.error(`send-nurture-starter-email: Resend error tras reintento: ${res.status} ${text}`);
    return { ok: false, error: `resend_${res.status}` };
  }
  return { ok: true };
}

// --- Consultas contra starter_leads (service role, REST) ---------------------

async function restGet<T>(path: string, config: NurtureEmailConfig): Promise<T> {
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: config.serviceRole,
      Authorization: `Bearer ${config.serviceRole}`,
    },
  });
  if (!res.ok) throw new Error(`rest_get_failed_${res.status}`);
  return res.json();
}

async function restPatch(path: string, body: unknown, config: NurtureEmailConfig): Promise<void> {
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method: "PATCH",
    headers: {
      apikey: config.serviceRole,
      Authorization: `Bearer ${config.serviceRole}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`rest_patch_failed_${res.status}`);
}

// select=* (no select=id,email,lang) a propósito: PostgREST responde 400 si
// se pide una columna que no existe, y `lang` recién existe después de la
// migración 20261009000000_leads_lang.sql. Con * la función sirve igual
// antes y después: sin columna, lead.lang es undefined y renderEmail cae a
// español. Las filas son pocas columnas y se leen con service role.
export async function fetchLeadById(id: string, config: NurtureEmailConfig): Promise<StarterLead | null> {
  const rows = await restGet<StarterLead[]>(
    `starter_leads?id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
    config,
  );
  return rows[0] ?? null;
}

const BATCH_LIMIT = 200; // tope por corrida del cron — mismo criterio que diagnóstico: salvaguarda contra un bug de filtro, no una expectativa de tráfico real.

// Email 2: sin edad mínima a propósito (mismo diseño anti-spam retroactivo
// que diagnóstico, ver 20260913173000_diagnostico_nurture_send.sql) — se
// manda una sola vez a quien todavía no lo tenga marcado, sin importar
// cuándo se creó el lead.
export async function fetchEligibleForEmail2(config: NurtureEmailConfig): Promise<StarterLead[]> {
  return await restGet<StarterLead[]>(
    `starter_leads?select=*` +
      `&unsubscribed_at=is.null&consent_marketing=is.true&consent_confirmed_at=not.is.null&account_created_at=is.null&email2_sent_at=is.null` +
      `&limit=${BATCH_LIMIT}`,
    config,
  );
}

// Email 3: solo si ya se mandó el 2 y pasaron >= 3 días desde ESE envío (no
// desde la creación del lead) — así nunca se manda 2 y 3 en la misma corrida.
export async function fetchEligibleForEmail3(config: NurtureEmailConfig): Promise<StarterLead[]> {
  const cutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  return await restGet<StarterLead[]>(
    `starter_leads?select=*` +
      `&unsubscribed_at=is.null&consent_marketing=is.true&consent_confirmed_at=not.is.null&account_created_at=is.null` +
      `&email3_sent_at=is.null&email2_sent_at=not.is.null&email2_sent_at=lte.${cutoff}` +
      `&limit=${BATCH_LIMIT}`,
    config,
  );
}

export async function markSent(leadId: string, mode: NurtureMode, config: NurtureEmailConfig): Promise<void> {
  const column = mode === "welcome" ? "email1_sent_at" : mode === "day2" ? "email2_sent_at" : "email3_sent_at";
  await restPatch(`starter_leads?id=eq.${encodeURIComponent(leadId)}`, { [column]: new Date().toISOString() }, config);
}

export interface CronRunResult {
  email2: { attempted: number; sent: number; failed: number };
  email3: { attempted: number; sent: number; failed: number };
}

// Corre el batch de emails 2 y 3. Se llama desde index.ts en modo "cron"
// (autenticado con CRON_SECRET, no con la llamada pública del navegador).
export async function runCronBatch(config: NurtureEmailConfig): Promise<CronRunResult> {
  const result: CronRunResult = {
    email2: { attempted: 0, sent: 0, failed: 0 },
    email3: { attempted: 0, sent: 0, failed: 0 },
  };

  const leads2 = await fetchEligibleForEmail2(config);
  result.email2.attempted = leads2.length;
  for (const lead of leads2) {
    const rendered = renderEmail("day2", lead, config);
    const sent = await sendViaResend(lead.email, rendered, config);
    if (sent.ok) {
      await markSent(lead.id, "day2", config);
      result.email2.sent++;
    } else {
      result.email2.failed++;
      console.error(`send-nurture-starter-email: día2 falló para lead ${lead.id}: ${sent.error}`);
    }
  }

  const leads3 = await fetchEligibleForEmail3(config);
  result.email3.attempted = leads3.length;
  for (const lead of leads3) {
    const rendered = renderEmail("day5", lead, config);
    const sent = await sendViaResend(lead.email, rendered, config);
    if (sent.ok) {
      await markSent(lead.id, "day5", config);
      result.email3.sent++;
    } else {
      result.email3.failed++;
      console.error(`send-nurture-starter-email: día5 falló para lead ${lead.id}: ${sent.error}`);
    }
  }

  return result;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WelcomeResult =
  | { ok: true; state?: "already_sent" | "unsubscribed" }
  | { ok: false; error: string };

// La bienvenida es transaccional (la pidió la persona al registrarse), pero
// sale una sola vez por fila y nunca a quien se dio de baja: antes cualquiera
// con el id de un lead podía dispararla de nuevo (auditoría 18-oct-2026).
// Mismo patrón que processWelcome de send-nurture-diagnostico-email.
export async function processWelcome(leadId: unknown, config: NurtureEmailConfig): Promise<WelcomeResult> {
  if (typeof leadId !== "string" || !UUID_RE.test(leadId)) return { ok: false, error: "invalid_lead_id" };
  const lead = await fetchLeadById(leadId, config);
  if (!lead) return { ok: false, error: "lead_not_found" };
  if (lead.email1_sent_at) return { ok: true, state: "already_sent" };
  if (lead.unsubscribed_at) return { ok: true, state: "unsubscribed" };
  const gate = await welcomeGate(
    "starter_leads",
    { id: lead.id, email: lead.email, email1_sent_at: lead.email1_sent_at ?? null, unsubscribed_at: lead.unsubscribed_at ?? null },
    { supabaseUrl: config.supabaseUrl, serviceRole: config.serviceRole },
  );
  if (gate === "unsubscribed") return { ok: true, state: "unsubscribed" };
  if (gate !== "send") return { ok: true, state: "already_sent" };
  const rendered = renderEmail("welcome", lead, config);
  const result = await sendViaResend(lead.email, rendered, config);
  if (!result.ok) {
    await releaseWelcome("starter_leads", lead.id, { supabaseUrl: config.supabaseUrl, serviceRole: config.serviceRole });
    return { ok: false, error: result.error ?? "send_failed" };
  }
  return { ok: true };
}
