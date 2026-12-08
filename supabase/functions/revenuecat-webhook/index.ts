// moyiq — Webhook de RevenueCat (compra de Pro en la App Store) → licencia en
// Supabase atada a la cuenta. Solo wiring: la lógica y sus tests viven en
// ./revenuecatLogic.ts (este archivo lee Deno.env y no se importa desde Node).
//
// Secrets (Supabase → Edge Functions → Secrets), ver docs/ios-store-billing.md:
//   REVENUECAT_WEBHOOK_AUTH     ← obligatorio: el mismo valor que el campo
//                                 "Authorization header value" del webhook en RevenueCat
//   REVENUECAT_LICENSE_SECRET   ← obligatorio: secreto largo al azar para derivar las
//                                 claves de licencia. NO se rota.
//   REVENUECAT_ENTITLEMENT_ID   ← opcional, "pro" por defecto
//   REVENUECAT_ALLOW_SANDBOX    ← opcional, "true" por defecto (la revisión de Apple
//                                 compra en sandbox). "false" para ignorar sandbox.
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ← los inyecta Supabase solo
//
// RevenueCat → Project → Integrations → Webhooks:
//   https://nelwgbcddwiaimzbcuas.supabase.co/functions/v1/revenuecat-webhook
// Se despliega con --no-verify-jwt (RevenueCat no manda JWT; supabase/config.toml).
//
// Logs: sin correos. Para correlacionar alcanza la ref rc:<uid>:<transacción>.

import { handleRevenueCatEvent, isAuthorized, type RcConfig } from "./revenuecatLogic.ts";
import { withErrorReporting } from "../_shared/errorReport.ts";

const AUTH = Deno.env.get("REVENUECAT_WEBHOOK_AUTH") ?? "";
const config: RcConfig = {
  supabaseUrl: Deno.env.get("SUPABASE_URL")!,
  serviceRole: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  licenseSecret: Deno.env.get("REVENUECAT_LICENSE_SECRET") ?? "",
  entitlementId: Deno.env.get("REVENUECAT_ENTITLEMENT_ID") || "pro",
  allowSandbox: (Deno.env.get("REVENUECAT_ALLOW_SANDBOX") ?? "true") !== "false",
};

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});

Deno.serve(withErrorReporting("revenuecat-webhook", async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (!AUTH || !config.licenseSecret) {
    console.error("revenuecat-webhook: faltan REVENUECAT_WEBHOOK_AUTH o REVENUECAT_LICENSE_SECRET");
    return json(500, { error: "not_configured" });
  }
  if (!isAuthorized(req.headers.get("authorization"), AUTH)) return json(401, { error: "unauthorized" });
  let payload: unknown;
  try { payload = await req.json(); } catch { return json(400, { error: "bad_json" }); }
  const r = await handleRevenueCatEvent(payload, config);
  return json(r.status, r.body);
}));
