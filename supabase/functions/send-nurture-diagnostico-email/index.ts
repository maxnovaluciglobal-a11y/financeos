// FinanceOS/moyiq — Envío de la secuencia nurture post-Diagnóstico Exprés.
// Supabase Edge Function (Deno). Dos formas de invocarla:
//
// 1. Público, desde el navegador (diagnostico.html, justo después de que
//    register_diagnostico_lead responde ok:true): { mode: "welcome", leadId }
//    — manda el email 1 inmediato. CORS restringido a los orígenes de la
//    landing/app, igual criterio que send-report-email.
//
// 2. Cron (pg_cron + pg_net, ver migración 20260913173000): { mode: "cron" }
//    con header x-cron-secret. Sin ese secreto no procesa nada — evita que
//    cualquiera dispare un envío masivo pegándole al endpoint público.
//
// La lógica vive en ./nurtureEmailLogic.ts — mismo motivo que
// reportEmailLogic.ts: este archivo lee Deno.env.get() a nivel de módulo.
//
// Secrets necesarios (Supabase → Edge Functions → Secrets):
//   NURTURE_RESEND_API_KEY (RESEND_API_KEY de respaldo, ../_shared/resendKey.ts, APP-N5)
//   NURTURE_FROM_EMAIL                      ← "moyiq <hola@moyiq.app>", nuevo, ver reporte
//   CRON_SECRET                             ← nuevo, generar con `openssl rand -hex 32`
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ← los inyecta Supabase solo

import { resolveResendApiKey } from "../_shared/resendKey.ts";
import {
  runCronBatch,
  processWelcome,
  type NurtureEmailConfig,
} from "./nurtureEmailLogic.ts";
import { secretEquals } from "../_shared/secretEquals.ts";
import { corsHeaders } from "./cors.ts";
import { withErrorReporting } from "../_shared/errorReport.ts";
import { brandedSender } from "../_shared/emailSender.ts";

const config: NurtureEmailConfig = {
  supabaseUrl: Deno.env.get("SUPABASE_URL")!,
  serviceRole: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  // NURTURE_RESEND_API_KEY primero (scopeada a moyiq.app); RESEND_API_KEY solo
  // de respaldo, como en optin, cancelación y stripe-webhook (APP-N5).
  resendApiKey: resolveResendApiKey((name) => Deno.env.get(name)),
  fromEmail: brandedSender(Deno.env.get("NURTURE_FROM_EMAIL"), "hola@moyiq.app"),
  cronSecret: Deno.env.get("CRON_SECRET"),
  landingUrl: Deno.env.get("LANDING_URL") ?? "https://moyiq.app",
};

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

Deno.serve(withErrorReporting("send-nurture-diagnostico-email", async (req) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405, origin);
  }

  let payload: Record<string, unknown> | null;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "bad_json" }, 400, origin);
  }

  const mode = payload?.mode;

  if (mode === "cron") {
    const secret = req.headers.get("x-cron-secret");
    if (!secretEquals(secret, config.cronSecret)) {
      return json({ ok: false, error: "unauthorized" }, 401, origin);
    }
    const result = await runCronBatch(config);
    return json({ ok: true, result }, 200, origin);
  }

  if (mode === "welcome") {
    const result = await processWelcome(payload?.leadId, config);
    const status = result.ok
      ? 200
      : result.error === "invalid_lead_id"
        ? 400
        : result.error === "lead_not_found"
          ? 404
          : result.error === "not_requested"
            ? 403
            : 502;
    return json(result, status, origin);
  }

  return json({ ok: false, error: "invalid_mode" }, 400, origin);
}));
