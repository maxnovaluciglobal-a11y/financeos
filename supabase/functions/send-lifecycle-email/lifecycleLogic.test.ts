import { describe, it, expect, vi } from "vitest";
import { renderLifecycleEmail, runLifecycleCron, sendPreview, unsubscribeUrl, type LifecycleConfig } from "./lifecycleLogic.ts";
import { LIFECYCLE_STEPS } from "./lifecycleTemplates.ts";
import { EMAIL_LOGO_URL } from "../_shared/emailLayout.ts";

const CFG: LifecycleConfig = { supabaseUrl: "https://p.supabase.co", serviceRole: "sr", resendApiKey: "re", fromEmail: "moyiq <hola@moyiq.app>", cronSecret: "s" };
const SEND_ID = "11111111-2222-3333-4444-555555555555";
const ROW = (step: string) => ({ user_id: "u-" + step, email: step + "@x.com", lang: "es", step }) as any;

function fakeFetch(rows: unknown[], { resendOk = true, claim = SEND_ID as string | null } = {}) {
  const calls: { url: string; body: any }[] = [];
  const fn = vi.fn(async (url: string, init: any) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url, body });
    if (url.endsWith("/rpc/lifecycle_emails_due")) return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
    if (url.endsWith("/rpc/lifecycle_email_claim")) return { ok: true, status: 200, text: async () => JSON.stringify(claim) };
    if (url.endsWith("/rpc/lifecycle_email_release")) return { ok: true, status: 200, text: async () => "" };
    if (url.includes("api.resend.com")) return { ok: resendOk, status: resendOk ? 200 : 500, text: async () => "" };
    return { ok: false, status: 404, text: async () => "" };
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("send-lifecycle-email: copy", () => {
  it("4 idiomas, 4 pasos: logo, baja, sin precios, sin voseo ni exclamaciones; alemán de Sie", () => {
    for (const lang of ["es", "en", "pt", "de"]) {
      for (const step of LIFECYCLE_STEPS) {
        const r = renderLifecycleEmail(step, lang, SEND_ID);
        const text = r.subject + " " + r.text;
        expect(r.html).toContain(EMAIL_LOGO_URL);
        expect(r.html).toContain(unsubscribeUrl(SEND_ID));
        expect(text).not.toMatch(/[¡!]/);
        expect(text).not.toMatch(/US\$|€|\bPro\b|precio|price|preço|Preis/i);
        if (lang === "es") expect(text).not.toMatch(/\b(podés|tenés|querés|vos|anotá|importá|abrí)\b/i);
        if (lang === "de") expect(text).not.toMatch(/\b(du|dein|deine|dich|dir)\b/i);
      }
    }
  });
  it("día 3 lleva a Importar; el resto al Inicio", () => {
    expect(renderLifecycleEmail("activation_3", "es", SEND_ID).html).toContain("open=import");
    expect(renderLifecycleEmail("comeback_14", "es", SEND_ID).html).toContain("open=dashboard");
  });
  it("idioma desconocido cae a español", () => {
    expect(renderLifecycleEmail("activation_1", "fr", SEND_ID).subject).toMatch(/primer movimiento/);
  });
});

describe("send-lifecycle-email: cron", () => {
  it("reclama, manda con List-Unsubscribe del envío y cuenta", async () => {
    const { fn, calls } = fakeFetch([ROW("activation_1"), ROW("comeback_14")]);
    const r = await runLifecycleCron(CFG, { fetchImpl: fn });
    expect(r).toMatchObject({ candidates: 2, sent: 2, failed: 0, skipped: 0 });
    expect(r.due.activation_1).toBe(1);
    const mail = calls.find((c) => c.url.includes("resend"))!.body;
    expect(mail.headers["List-Unsubscribe"]).toContain(`t=lifecycle&id=${SEND_ID}`);
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });
  it("dry_run no reclama ni manda", async () => {
    const { fn, calls } = fakeFetch([ROW("activation_7")]);
    const r = await runLifecycleCron(CFG, { fetchImpl: fn, dryRun: true });
    expect(r.due.activation_7).toBe(1);
    expect(calls.some((c) => c.url.includes("claim") || c.url.includes("resend"))).toBe(false);
  });
  it("ya reclamado: se salta", async () => {
    const { fn, calls } = fakeFetch([ROW("activation_3")], { claim: null });
    const r = await runLifecycleCron(CFG, { fetchImpl: fn });
    expect(r.skipped).toBe(1);
    expect(calls.some((c) => c.url.includes("resend"))).toBe(false);
  });
  it("Resend falla: suelta el reclamo", async () => {
    const { fn, calls } = fakeFetch([ROW("activation_1")], { resendOk: false });
    const r = await runLifecycleCron(CFG, { fetchImpl: fn });
    expect(r.failed).toBe(1);
    expect(calls.some((c) => c.url.endsWith("/rpc/lifecycle_email_release"))).toBe(true);
  });
  it("vista previa solo a la cuenta de empresa", async () => {
    const { fn } = fakeFetch([]);
    expect(await sendPreview("otro@x.com", "activation_1", "es", CFG, fn)).toEqual({ ok: false, error: "recipient_not_allowed" });
    expect(await sendPreview("maxnovaluciglobal@gmail.com", "nope", "es", CFG, fn)).toEqual({ ok: false, error: "invalid_step" });
    expect((await sendPreview("maxnovaluciglobal@gmail.com", "comeback_14", "de", CFG, fn)).ok).toBe(true);
  });
});
