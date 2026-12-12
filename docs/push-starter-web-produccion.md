# Avisos push para Starter web: plan para producción (12-dic-2026)

Rama `feat/push-starter-web`. **Nada de esto está aplicado ni desplegado**: espera el OK de Walter.

## Qué cambia

| Pieza | Cambio |
|---|---|
| Migración `20261212140000_push_subscriptions_by_account.sql` | `push_subscriptions.user_id` (FK a `auth.users`, borra en cascada), `key_hash` admite NULL con un check de que haya al menos uno de los dos. `save_push_subscription` (misma firma y ACL) anota también la cuenta. RPC nueva `save_account_push_subscription` (authenticated) para cuentas sin licencia, 10 por cuenta. RPC nueva `push_targets_for_license` (solo service_role) para send-push. |
| `send-push` | Pide los destinos a `push_targets_for_license`: la licencia más las cuentas que la usan. |
| App (`core/push.js`, `pushAsk.js`, `pushAutoAsk.js`, Primeros pasos, Ajustes › Notificaciones) | Ofrece y activa los avisos sin licencia. Con licencia guarda como antes; sin licencia, o si el servidor rechaza la licencia guardada (prueba vencida), guarda por cuenta. |
| Sin cambios | `invest_alert_push_targets`: las alertas de Inversiones siguen yendo solo a suscripciones con licencia (Pro). La pantalla de Inversiones sigue mostrando "parte de Pro". |

## Orden (importa)

La app nueva llama a `save_account_push_subscription` y `send-push` nuevo llama a `push_targets_for_license`: las dos fallan si la migración no está. La migración sola no rompe nada de lo que corre hoy (la app y send-push actuales siguen funcionando con ella).

1. **Chequeo previo (solo lectura).** Todas las filas tienen que dar `ok = true`:
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas --workdir "$(mktemp -d)" \
     -f "$PWD/supabase/verify/2026-12-12-push-by-account-preapply.sql"
   ```
2. **Migración** (nunca `supabase db push`, el historial es compartido con invest-web):
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas --workdir "$(mktemp -d)" \
     -f "$PWD/supabase/migrations/20261212140000_push_subscriptions_by_account.sql"
   supabase migration repair --status applied 20261212140000 --linked --project-ref nelwgbcddwiaimzbcuas
   ```
3. **Verificar en producción** (solo lectura):
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
     "select column_name, is_nullable from information_schema.columns where table_schema='public' and table_name='push_subscriptions' and column_name in ('user_id','key_hash');"
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
     "select p.oid::regprocedure, p.proacl from pg_proc p where p.proname in ('save_account_push_subscription','push_targets_for_license','save_push_subscription');"
   ```
   Esperado: `user_id` YES, `key_hash` YES; `save_account_push_subscription` ejecutable por `authenticated` y `service_role` (no `anon` ni PUBLIC); `push_targets_for_license` solo `service_role`. También `node scripts/aclCheck.mjs` contra el catálogo de producción (`supabase/tests/acl_catalog.sql`).
4. **send-push**, desde el árbol principal ya en `main` (verifica JWT: **sin** `--no-verify-jwt`):
   ```bash
   supabase functions deploy send-push --project-ref nelwgbcddwiaimzbcuas
   ```
5. **App**: merge a `main` y el deploy de siempre (`./deploy.sh`).
6. **Prueba real**: con una cuenta Starter en Chrome de escritorio, Ajustes › Notificaciones › Activar. Después:
   ```bash
   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas \
     "select count(*) filter (where key_hash is null) as solo_cuenta, count(*) filter (where user_id is not null) as con_cuenta, count(*) as total from public.push_subscriptions;"
   ```
   `solo_cuenta` tiene que subir en 1.

## Volver atrás

- App o send-push: volver a desplegar la versión anterior. La migración puede quedar: es compatible con el código de antes.
- Migración (solo si hiciera falta): `drop function public.save_account_push_subscription(text,text,text); drop function public.push_targets_for_license(text);`, borrar las filas con `key_hash is null`, volver a poner `not null` en `key_hash` y recrear `save_push_subscription` desde la sección 9 de `20261126000000_reverse_trial.sql`. La columna `user_id` puede quedar.

## A tener en cuenta

- **Qué recibe hoy un Starter.** send-push solo manda el recordatorio de fin de prueba, y las alertas de Inversiones son Pro. Una cuenta Starter que activa los avisos recibe ese recordatorio si después empieza la prueba. Mientras no haya otro aviso del servidor para Starter (recordatorios de uso, novedades), el permiso queda dado pero sin envíos.
- El texto de Ajustes (`settings.push.channel.sends`) habla de la prueba, la licencia y las alertas de precio de Inversiones. Para Starter conviene una variante (decisión de copy, en 4 idiomas).
- Al terminar la prueba, `fnos_end_pro_trial` sigue borrando las suscripciones de la licencia de prueba. La app vuelve a guardar la de ese dispositivo por cuenta la próxima vez que se abre (una vez por sesión), así que no hace falta tocar esa función.
- Borrar la cuenta borra sus suscripciones sin licencia por la FK (`on delete cascade` al borrar `auth.users`).

## Pruebas

- `supabase/tests/push_subscriptions_by_account.sql` (base local, job `db` del CI): sesión obligatoria y no anónima, validación de endpoint, tope de 10 por cuenta, la cuenta anotada en las de licencia, cambio de dueño de un endpoint, destinos de send-push (licencia + cuentas, tope de 10, sin endpoints fuera de la lista), ACL y borrado en cascada.
- `src/core/push.test.js`: Starter guarda por cuenta; Pro guarda con la licencia; una licencia rechazada (`invalid_license`, `not_owner`) cae a la cuenta.
- `supabase/functions/send-push/pushTargets.test.ts`: send-push usa la RPC.
