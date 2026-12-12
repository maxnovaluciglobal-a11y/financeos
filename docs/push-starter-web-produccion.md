# Avisos push para Starter web: plan para producción (12-dic-2026)

**Estado (12-dic-2026): todo en producción**, con el OK de Walter. PR maxnovaluciglobal-a11y/financeos#27, `main` = `cb81a7e5`.
- Migraciones `20261212140000` y `20261212150000` aplicadas y registradas con `migration repair`; cron `lifecycle-push-daily` a las `7 16 * * *`; las funciones nuevas solo para `service_role`.
- `send-lifecycle-push` v1 (`verify_jwt=false`; sin secreto 401) y `send-push` v28 (`verify_jwt=true`; sin JWT 401).
- `dry_run` lanzado desde la base con `net.http_post` y `private.get_secret('cron_secret')` (el secreto no sale de la base): 200, 0 cuentas.
- App publicada por Vercel desde `main`: app. y demo. sirven `/app/push-sw.js` (no `/push-sw.js`) con el texto `comeback`.
- Correo y push del mismo día: resuelto el 12-dic (Walter). El push pasó al día 17 con la migración `20261212160000_lifecycle_push_day17.sql`; el correo de regreso sigue el día 14.
- Falta: la prueba real con una cuenta Starter (paso 7).
- Android e iOS: no aplica. La app de tienda oculta el push web (`isNativeApp()`) y usa avisos locales.

## Qué cambia

| Pieza | Cambio |
|---|---|
| Migración `20261212140000_push_subscriptions_by_account.sql` (**aplicada**) | `push_subscriptions.user_id` (FK a `auth.users`, borra en cascada); `key_hash` admite NULL con un check de que haya al menos uno de los dos. `save_push_subscription` (misma firma y ACL) anota también la cuenta. RPC `save_account_push_subscription` (authenticated) para cuentas sin licencia, 10 por cuenta. RPC `push_targets_for_license` (solo service_role) para send-push. |
| Migración `20261212150000_lifecycle_push_comeback.sql` | Aviso push de regreso: tabla `lifecycle_pushes` (una vez por cuenta), `lifecycle_pushes_due`, `lifecycle_push_claim` / `lifecycle_push_release` (solo service_role) y el cron diario `lifecycle-push-daily` (16:07 UTC) que llama a `send-lifecycle-push`. |
| `send-push` | Pide los destinos a `push_targets_for_license`: la licencia más las cuentas que la usan. |
| `send-lifecycle-push` (función nueva) | Manda el aviso de regreso. `verify_jwt = false` + `x-cron-secret`, modos `cron` y `dry_run`. |
| `public/push-sw.js` | Texto del aviso de regreso (`i18n.key = 'comeback'`) en es/en/pt/de. |
| App | Ofrece y activa los avisos sin licencia (Ajustes, Primeros pasos, pedido automático). Con licencia guarda como antes; sin licencia, o si el servidor rechaza la licencia guardada, guarda por cuenta. Para Starter, Ajustes dice lo que sí recibe (`settings.push.channel.sendsStarter`), la hoja de pre-permiso muestra el aviso de regreso y el de fin de prueba, y Primeros pasos usa `steps.alerts.descStarter`. |
| Sin cambios | `invest_alert_push_targets`: las alertas de Inversiones siguen yendo solo a suscripciones con licencia (Pro). |

## El aviso de regreso

- **Criterio:** el mismo que el correo `comeback_14` de `lifecycle_emails_due`. La cuenta tiene que tener el hito `first_tx`, su último día de uso (`app_activity_days`) tiene que ser de hace 17 a 20 días (desde la migración `20261212160000`; el correo va el día 14), y se manda una vez por cuenta. Se excluyen las cuentas internas. No pide correo confirmado, porque el aviso va al navegador que la persona activó.
- **Dispositivos:** las suscripciones de la cuenta (`user_id`) más las de sus licencias que todavía no tienen la cuenta anotada (filas de antes). Solo servicios push conocidos, 5 por cuenta y 200 cuentas por corrida.
- **Baja:** se respeta `lifecycle_email_optout`, así que quien se dio de baja de los correos de activación y regreso tampoco recibe el aviso. No hace falta una baja propia del push: los avisos son opt-in, y apagarlos en Ajustes o en el navegador borra la suscripción, con lo que no queda a quién mandarlo.
- **Duplicados:** antes de mandar se reclama una fila de `lifecycle_pushes` por cuenta. Si el aviso no llega a ningún dispositivo, se suelta y se reintenta al día siguiente mientras la cuenta siga en la ventana. Lo que no entra en el presupuesto de 40 s de envíos queda sin reclamar, para el día siguiente.
- **Resultado por dispositivo:** se registra con `push_subscriptions_record`. Un 2xx pone los fallos en 0 y un 404/410 borra la suscripción; los demás errores no suman fallos. Si había a quién mandar y no llegó nada, la función responde 502: `withErrorReporting` lo registra y uptime-alert avisa.
- **Por qué una función aparte y no dentro de send-push:**
  - send-push es la única función con `verify_jwt = true`, una excepción histórica. Las funciones de cron nuevas (`send-lifecycle-email`, `invest-alerts-check`) usan `x-cron-secret` con `verify_jwt = false`.
  - send-push recorre licencias en prueba y este aviso recorre cuentas: un fallo o el límite de tiempo de uno no debe tapar al otro.
  - Tiene su propio horario y modo `dry_run`.
  - Usa los mismos secrets VAPID, que son de todo el proyecto.
- **Mismo día que el correo:** la cuenta que tiene correo confirmado y push activo recibe las dos cosas el mismo día (correo a las 15:17 UTC y push a las 16:07 UTC). **Decisión pendiente de Walter**, con tres opciones:
  - dejarlo así;
  - que el correo excluya a quien recibió el push;
  - mover el push a otro día de la ventana, por ejemplo el 17.
- **Texto (es):** "Hace unas semanas que no abres moyiq. Ponerte al día con tus movimientos toma unos minutos." No lleva montos, exclamaciones ni voseo, y en alemán usa "Sie". El servidor manda el respaldo en el idioma de la cuenta y el service worker lo muestra en el idioma del navegador.

## Orden (importa)

La app nueva llama a `save_account_push_subscription`, que ya está en prod. El `send-push` nuevo llama a `push_targets_for_license`, también ya en prod. `send-lifecycle-push` necesita la migración `20261212150000`, y el cron de esa migración llama a la función. El service worker nuevo sale con la app. Un aviso `comeback` que llegue a un service worker viejo se ve igual, porque trae el texto de respaldo en `body`.

1. ~~Migración `20261212140000`~~ (hecho el 12-dic-2026).
2. ~~**Merge a `main`**~~ (hecho, fast-forward a `cb81a7e5`). Las funciones se despliegan desde el árbol principal en `main`.
3. ~~**Función nueva antes que su cron**~~ (hecho):
   ```bash
   supabase functions deploy send-lifecycle-push --no-verify-jwt --use-api --project-ref nelwgbcddwiaimzbcuas
   curl -s -X POST https://nelwgbcddwiaimzbcuas.supabase.co/functions/v1/send-lifecycle-push \
     -H "x-cron-secret: $CRON_SECRET" -H 'Content-Type: application/json' -d '{"mode":"dry_run"}'
   ```
   Hasta que esté la migración, el `dry_run` responde 500 (`rpc_lifecycle_pushes_due_404`). Con eso se comprueba el despliegue y el secreto. El secreto se toma del gestor de secretos y nunca se pega en el chat.
4. ~~**Migración `20261212150000`**~~ (hecho) (nunca `supabase db push`, porque el historial es compartido con invest-web):
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas --workdir "$(mktemp -d)" \
     -f "$PWD/supabase/migrations/20261212150000_lifecycle_push_comeback.sql"
   supabase migration repair --status applied 20261212150000 --linked --project-ref nelwgbcddwiaimzbcuas
   ```
   Verificar:
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
     "select jobname, schedule from cron.job where jobname = 'lifecycle-push-daily';"
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
     "select p.oid::regprocedure, p.proacl from pg_proc p where p.proname in ('lifecycle_pushes_due','lifecycle_push_claim','lifecycle_push_release');"
   ```
   Esperado: el cron a las `7 16 * * *` y las tres funciones solo para `service_role`. Después, el mismo `dry_run` del paso 3 tiene que responder 200 con `accounts` y `devices`.
5. ~~**send-push**~~ (hecho, v28; verifica JWT, así que va **sin** `--no-verify-jwt`):
   ```bash
   supabase functions deploy send-push --project-ref nelwgbcddwiaimzbcuas
   ```
6. ~~**App**~~ (hecho: el push a `main` la publicó por Vercel; lleva el service worker nuevo).
7. **Prueba real**:
   - Con una cuenta Starter en Chrome de escritorio, ir a Ajustes › Notificaciones › Activar. El texto tiene que hablar del recordatorio a las dos semanas y del fin de la prueba.
   - Después:
     ```bash
     supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
       "select count(*) filter (where key_hash is null) as solo_cuenta, count(*) filter (where user_id is not null) as con_cuenta, count(*) as total from public.push_subscriptions;"
     ```
     `solo_cuenta` tiene que subir en 1.
   - Al día siguiente de la primera corrida, revisar `select count(*) from public.lifecycle_pushes;` y `edge_function_errors`.

## Volver atrás

- **Aviso de regreso:** `select cron.unschedule('lifecycle-push-daily');` lo apaga sin tocar nada más. Las tablas y funciones pueden quedar.
- **App, send-push o send-lifecycle-push:** volver a desplegar la versión anterior. Las migraciones son compatibles con el código de antes.
- **Migración `20261212140000`** (solo si hiciera falta):
  1. `drop function public.save_account_push_subscription(text,text,text); drop function public.push_targets_for_license(text);`
  2. Borrar las filas con `key_hash is null` y volver a poner `not null` en `key_hash`.
  3. Recrear `save_push_subscription` desde la sección 9 de `20261126000000_reverse_trial.sql`.

  La columna `user_id` puede quedar.

## A tener en cuenta

- Al terminar la prueba, `fnos_end_pro_trial` sigue borrando las suscripciones de la licencia de prueba. La app vuelve a guardar la de ese dispositivo por cuenta la próxima vez que se abre (una vez por sesión).
- Borrar la cuenta borra sus suscripciones sin licencia y su registro de `lifecycle_pushes` por la FK.
- La hoja de pre-permiso **con licencia** sigue mostrando ejemplos de presupuesto y pago fijo (`la.ex.budget`, `la.ex.fixedDue`), que el servidor no manda por push web. Corregirlo es una decisión aparte; para Starter ya muestra solo lo que recibe.

## Pruebas

- `supabase/tests/push_subscriptions_by_account.sql` y `supabase/tests/lifecycle_push_comeback.sql`, en la base local (job `db` del CI). La primera cubre las suscripciones por cuenta; la segunda, el aviso de regreso: ventana de 14 a 21 días, baja, cuentas internas, dispositivos por cuenta y por licencia, claim/release, ACL, borrado en cascada y cron.
- `node scripts/aclCheck.mjs` contra la base local reconstruida: sale con código 0.
- `src/core/push.test.js`, `supabase/functions/send-push/pushTargets.test.ts`, `supabase/functions/send-lifecycle-push/lifecyclePushLogic.test.ts` (incluye que el texto sea el mismo que el del service worker) y `src/i18n/guide/starterPush.test.js`.
