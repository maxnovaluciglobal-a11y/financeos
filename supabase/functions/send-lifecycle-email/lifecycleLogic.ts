// supabase/functions/send-lifecycle-email/lifecycleLogic.ts
// Correos de activación (días 1, 3 y 7 sin primer movimiento) y de regreso
// (14 días sin abrir la app), decisión de Walter del 12-dic-2026. Los decide la
// base (lifecycle_emails_due, migración 20261212130000) con hitos sin datos
// financieros; acá solo se arman y se mandan por Resend.
//
// Idempotencia: cada correo se RECLAMA antes de mandarlo (lifecycle_email_claim
// devuelve el id que va en el enlace de baja) y se SUELTA si Resend falla.
// Baja: List-Unsubscribe con un clic (lead-unsubscribe, t=lifecycle) y enlace
// en el pie que abre la app (?unsub=lifecycle&id=). Una baja corta todos los pasos.
//
// Pruebas: mode "dry_run" (no manda ni reclama nada) y mode "preview" (manda un
// paso a la cuenta de empresa). Las dos exigen x-cron-secret. index.ts es wiring.
import { pickLang } from "../_shared/emailLang.ts";
import { appLink, type AppDestination } from "../_shared/appLinks.ts";
import { COMPANY_POSTAL_HTML, listUnsubscribeHeaders } from "../_shared/marketingEmail.ts";
import { emailButton, emailLayout } from "../_shared/emailLayout.ts";
import { htmlToText } from "../_shared/emailText.ts";
import { SUPPORT_REPLY_TO } from "../_shared/emailSender.ts";
import { LIFECYCLE_STEPS, LIFECYCLE_TEMPLATES, type LifecycleStep } from "./lifecycleTemplates.ts";

export type { LifecycleStep };
export { LIFECYCLE_STEPS };
export const PREVIEW_ALLOWED = ["maxnovaluciglobal@gmail.com"];
export const APP_UNSUBSCRIBE_URL = "https://app.moyiq.app/app/";

export interface LifecycleRow { user_id: string; email: string; lang?: string | null; step: LifecycleStep }
export interface LifecycleConfig { supabaseUrl: string; serviceRole: string; resendApiKey?: string; fromEmail: string; cronSecret?: string }
export interface RenderedEmail { subject: string; html: string; text: string }

const STEP_LINK: Record<LifecycleStep, AppDestination> = {
  activation_1: "dashboard",
  activation_3: "import",
  activation_7: "dashboard",
  comeback_14: "dashboard",
};

export function unsubscribeUrl(id: string): string {
  return `${APP_UNSUBSCRIBE_URL}?unsub=lifecycle&id=${encodeURIComponent(id)}`;
}

export function renderLifecycleEmail(step: LifecycleStep, lang: string | null | undefined, sendId: string): RenderedEmail {
  const l = pickLang(lang);
  const T = LIFECYCLE_TEMPLATES[l];
  const copy = T.steps[step];
  const html = emailLayout({
    lang: l,
    bodyHtml: `${copy.paragraphs.map((p) => `<p>${p}</p>`).join("\n      ")}
      ${emailButton(appLink(STEP_LINK[step], `lifecycle-${step}`), copy.cta)}`,
    footerHtml: `${T.why} <a href="${unsubscribeUrl(sendId)}">${T.unsubscribe}</a>. moyiq · ${COMPANY_POSTAL_HTML}.`,
    preheader: copy.preheader,
    title: copy.subject,
  });
  return { subject: copy.subject, html, text: htmlToText(html) };
}

function serviceHeaders(config: LifecycleConfig) {
  return { apikey: config.serviceRole, Authorization: `Bearer ${config.serviceRole}`, "Content-Type": "application/json" };
}

async function rpc<T>(name: string, body: unknown, config: LifecycleConfig, fetchImpl: typeof fetch): Promise<T> {
  const res = await fetchImpl(`${config.supabaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: serviceHeaders(config), body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`rpc_${name}_${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function sendViaResend(to: string, rendered: RenderedEmail, headers: Record<string, string>, config: LifecycleConfig, fetchImpl: typeof fetch = fetch): Promise<{ ok: boolean; error?: string }> {
  if (!config.resendApiKey) return { ok: false, error: "resend_not_configured" };
  const body = JSON.stringify({ from: config.fromEmail, to, reply_to: SUPPORT_REPLY_TO, subject: rendered.subject, html: rendered.html, text: rendered.text, headers });
  const attempt = () => fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.resendApiKey}`, "Content-Type": "application/json" },
    body,
  });
  let res = await attempt();
  if (!res.ok) res = await attempt();
  if (!res.ok) return { ok: false, error: `resend_${res.status}` };
  return { ok: true };
}

export interface CronResult { candidates: number; due: Record<LifecycleStep, number>; sent: number; failed: number; skipped: number; dryRun: boolean }

export async function runLifecycleCron(config: LifecycleConfig, { dryRun = false, now = Date.now(), fetchImpl = fetch }: { dryRun?: boolean; now?: number; fetchImpl?: typeof fetch } = {}): Promise<CronResult> {
  const rows = await rpc<LifecycleRow[]>("lifecycle_emails_due", { p_now: new Date(now).toISOString() }, config, fetchImpl);
  const result: CronResult = {
    candidates: rows?.length ?? 0,
    due: { activation_1: 0, activation_3: 0, activation_7: 0, comeback_14: 0 },
    sent: 0, failed: 0, skipped: 0, dryRun,
  };
  for (const row of rows ?? []) {
    if (!LIFECYCLE_STEPS.includes(row.step) || !row.email) continue;
    result.due[row.step]++;
    if (dryRun) continue;
    const id = await rpc<string | null>("lifecycle_email_claim", { p_user_id: row.user_id, p_step: row.step }, config, fetchImpl);
    if (!id) { result.skipped++; continue; }
    const sent = await sendViaResend(row.email, renderLifecycleEmail(row.step, row.lang, id), listUnsubscribeHeaders(config.supabaseUrl, "lifecycle", id), config, fetchImpl);
    if (sent.ok) { result.sent++; continue; }
    result.failed++;
    console.error(`send-lifecycle-email: ${row.step} falló para ${row.user_id}: ${sent.error}`);
    await rpc("lifecycle_email_release", { p_user_id: row.user_id, p_step: row.step }, config, fetchImpl);
  }
  return result;
}

export const PREVIEW_SUBJECT_PREFIX = "[Vista previa] ";

export async function sendPreview(to: unknown, step: unknown, lang: unknown, config: LifecycleConfig, fetchImpl: typeof fetch = fetch): Promise<{ ok: boolean; error?: string }> {
  const addr = String(to ?? "").trim().toLowerCase();
  if (!PREVIEW_ALLOWED.includes(addr)) return { ok: false, error: "recipient_not_allowed" };
  if (!LIFECYCLE_STEPS.includes(step as LifecycleStep)) return { ok: false, error: "invalid_step" };
  // Vista previa: un id de ejemplo (la baja no corresponde a ninguna cuenta).
  const r = renderLifecycleEmail(step as LifecycleStep, String(lang ?? "es"), "00000000-0000-0000-0000-000000000000");
  return await sendViaResend(addr, { ...r, subject: PREVIEW_SUBJECT_PREFIX + r.subject }, {}, config, fetchImpl);
}
