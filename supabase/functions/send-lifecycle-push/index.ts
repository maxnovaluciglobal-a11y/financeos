// send-lifecycle-push (12-dic-2026). Aviso push de regreso a los 14 días sin
// abrir la app. Ver ./lifecyclePushLogic.ts y la migración 20261212150000.
// Deploy: supabase functions deploy send-lifecycle-push --no-verify-jwt --use-api --project-ref nelwgbcddwiaimzbcuas
// Modos (todos POST con header x-cron-secret):
//   { mode: "cron" }    → manda los avisos que tocan (pg_cron 'lifecycle-push-daily')
//   { mode: "dry_run" } → cuenta cuentas y dispositivos, sin mandar ni reclamar nada
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (los mismos de
// send-push), CRON_SECRET. SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase.
import { secretEquals } from "../_shared/secretEquals.ts";
import { withErrorReporting } from "../_shared/errorReport.ts";
import { sendWebPush } from "../_shared/webPush.ts";
import { runFailed, runLifecyclePush } from "./lifecyclePushLogic.ts";

const FETCH_TIMEOUT_MS = 8000;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(withErrorReporting("send-lifecycle-push", async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!secretEquals(req.headers.get("x-cron-secret"), Deno.env.get("CRON_SECRET"))) return json({ ok: false, error: "unauthorized" }, 401);
  let payload: Record<string, unknown> | null;
  try { payload = await req.json(); } catch { return json({ ok: false, error: "bad_json" }, 400); }
  if (payload?.mode !== "cron" && payload?.mode !== "dry_run") return json({ ok: false, error: "invalid_mode" }, 400);

  const vapid = {
    publicKey: Deno.env.get("VAPID_PUBLIC_KEY")!,
    privateKey: Deno.env.get("VAPID_PRIVATE_KEY")!,
    subject: Deno.env.get("VAPID_SUBJECT") ?? "mailto:support@moyiq.app",
  };
  try {
    const result = await runLifecyclePush(
      { supabaseUrl: Deno.env.get("SUPABASE_URL")!, serviceRole: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! },
      { sendPush: (sub, p) => sendWebPush(sub, p, vapid, fetch, FETCH_TIMEOUT_MS), dryRun: payload.mode === "dry_run" },
    );
    // Nada llegó y hubo fallos: 502, así withErrorReporting lo registra y uptime-alert avisa.
    const failed = runFailed(result);
    return json({ ok: !failed, result }, failed ? 502 : 200);
  } catch (e) {
    console.error(`send-lifecycle-push: ${e instanceof Error ? e.message : String(e)}`);
    return json({ ok: false, error: "internal_error" }, 500);
  }
}));
