-- Avisos push del navegador también para cuentas Starter (sin licencia), 12-dic-2026.
-- Hasta ahora push_subscriptions solo se ataba a una licencia (key_hash, FK a
-- licenses): enablePush la exigía y una cuenta Starter de la web no podía
-- recibir avisos del servidor. Este cambio es aditivo: las suscripciones con
-- licencia siguen igual y las RPC que ya existen no cambian de firma.
--
--   1. push_subscriptions.user_id (FK a auth.users, on delete cascade: borrar
--      la cuenta borra sus suscripciones). key_hash pasa a admitir NULL y una
--      fila necesita al menos uno de los dos (push_subscriptions_owner_chk).
--      Índice parcial por cuenta.
--   2. save_push_subscription (misma firma, misma ACL): además de la licencia,
--      anota la cuenta de la sesión (auth.uid()) en user_id. Las filas viejas
--      la reciben solas la próxima vez que la app la vuelve a guardar al abrir
--      (core/pushRefresh.js, una vez por sesión).
--   3. save_account_push_subscription(endpoint, p256dh, auth), RPC nueva para
--      cuentas sin licencia: misma validación que save_push_subscription
--      (push_endpoint_allowed + base64url), exige sesión no anónima, guarda la
--      fila con user_id = auth.uid() y key_hash NULL y deja 10 por cuenta (se
--      van las más viejas). Volver a guardar un endpoint lo pasa a la cuenta
--      que llama y le quita la licencia anterior (mismo criterio que
--      save_push_subscription, que pisa key_hash).
--   4. push_targets_for_license(key_hash), solo service_role: destinos de
--      send-push para una licencia. Las filas de esa licencia más las de las
--      cuentas que la usan (user_entitlements o pro_trials), solo endpoints
--      permitidos, las 10 más recientes. Así una cuenta que activó los avisos
--      siendo Starter y después empezó la prueba recibe el recordatorio de fin
--      de prueba sin volver a guardar la suscripción.
--
-- No cambia invest_alert_push_targets: las alertas de Inversiones siguen
-- llegando solo a suscripciones con licencia (son de Pro).
-- fnos_end_pro_trial sigue borrando las filas de la licencia de prueba al
-- terminarla; la app vuelve a guardar la suscripción de este dispositivo como
-- Starter al abrir (pushRefresh), así que los avisos no se pierden.
--
-- Requiere 20261123000100 y 20261126000000.
-- Test: supabase/tests/push_subscriptions_by_account.sql (job `db` del CI).

-- 1. Columna, dueño obligatorio e índice.
alter table public.push_subscriptions
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.push_subscriptions alter column key_hash drop not null;
do $do$ begin
  alter table public.push_subscriptions
    add constraint push_subscriptions_owner_chk check (key_hash is not null or user_id is not null);
exception when duplicate_object then null;
end $do$;
create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id, created_at desc) where user_id is not null;
comment on column public.push_subscriptions.user_id is
  'Cuenta dueña de la suscripción (auth.uid() al guardarla). Con key_hash NULL es una suscripción sin licencia (Starter web, migración 20261212140000).';

-- 2. Con licencia: igual que en 20261126000000, más la cuenta de la sesión.
CREATE OR REPLACE FUNCTION public.save_push_subscription(p_key text, p_endpoint text, p_p256dh text, p_auth text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_hash text;
begin
  if p_endpoint is null or p_p256dh is null or p_auth is null then
    return jsonb_build_object('ok', false, 'error', 'bad_args');
  end if;
  if not public.push_endpoint_allowed(p_endpoint)
     or p_p256dh !~ '^[A-Za-z0-9_-]{40,200}={0,2}$'
     or p_auth !~ '^[A-Za-z0-9_-]{8,64}={0,2}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_endpoint');
  end if;
  v_hash := public.fnos_license_key_id(p_key);
  if not exists (select 1 from public.licenses where key_hash = v_hash and status = 'active'
                   and (expires_at is null or expires_at > now())) then
    return jsonb_build_object('ok', false, 'error', 'invalid_license');
  end if;
  if not public.fnos_caller_owns_license(v_hash) then
    return jsonb_build_object('ok', false, 'error', 'not_owner');
  end if;
  -- Dos altas simultáneas de la misma licencia no pasan el tope.
  perform pg_advisory_xact_lock(hashtext('push_subscriptions:' || v_hash));
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth, created_at)
  values (v_hash, auth.uid(), p_endpoint, p_p256dh, p_auth, clock_timestamp())
  on conflict (endpoint) do update
    set key_hash = excluded.key_hash, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth,
        created_at = excluded.created_at, fail_count = 0, first_failed_at = null;
  -- Tope: 10 por licencia; se van las más viejas.
  delete from public.push_subscriptions
   where key_hash = v_hash
     and id not in (
       select id from public.push_subscriptions
        where key_hash = v_hash
        order by created_at desc, id
        limit 10);
  return jsonb_build_object('ok', true);
end;
$function$
;

-- 3. Sin licencia: atada a la cuenta de la sesión.
create or replace function public.save_account_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public', 'extensions'
as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;
  if p_endpoint is null or p_p256dh is null or p_auth is null then
    return jsonb_build_object('ok', false, 'error', 'bad_args');
  end if;
  if not public.push_endpoint_allowed(p_endpoint)
     or p_p256dh !~ '^[A-Za-z0-9_-]{40,200}={0,2}$'
     or p_auth !~ '^[A-Za-z0-9_-]{8,64}={0,2}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_endpoint');
  end if;
  if not exists (select 1 from auth.users where id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;
  -- Dos altas simultáneas de la misma cuenta no pasan el tope.
  perform pg_advisory_xact_lock(hashtext('push_subscriptions:user:' || v_uid::text));
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth, created_at)
  values (null, v_uid, p_endpoint, p_p256dh, p_auth, clock_timestamp())
  on conflict (endpoint) do update
    set key_hash = null, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth,
        created_at = excluded.created_at, fail_count = 0, first_failed_at = null;
  -- Tope: 10 por cuenta; se van las más viejas.
  delete from public.push_subscriptions
   where user_id = v_uid
     and id not in (
       select id from public.push_subscriptions
        where user_id = v_uid
        order by created_at desc, id
        limit 10);
  return jsonb_build_object('ok', true);
end;
$function$;
comment on function public.save_account_push_subscription(text, text, text) is
  'Guarda la suscripción push de este navegador para la cuenta de la sesión, sin licencia (Starter web). Valida como save_push_subscription y deja 10 por cuenta. Migración 20261212140000.';
revoke all on function public.save_account_push_subscription(text, text, text) from public, anon, authenticated;
grant execute on function public.save_account_push_subscription(text, text, text) to authenticated, service_role;

-- 4. Destinos de send-push para una licencia.
create or replace function public.push_targets_for_license(p_key_hash text)
returns table (id uuid, endpoint text, p256dh text, auth text, last_sent_at timestamptz)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
  with owners as (
    select e.user_id
      from public.user_entitlements e
     where e.license_key is not null
       and public.fnos_license_id(e.license_key) = p_key_hash
    union
    select t.user_id from public.pro_trials t where t.key_hash = p_key_hash
  )
  select s.id, s.endpoint, s.p256dh, s.auth, s.last_sent_at
    from public.push_subscriptions s
   where p_key_hash is not null
     and (s.key_hash = p_key_hash or s.user_id in (select user_id from owners))
     and public.push_endpoint_allowed(s.endpoint)
   order by s.created_at desc, s.id
   limit 10
$function$;
comment on function public.push_targets_for_license(text) is
  'send-push: suscripciones de una licencia y de las cuentas que la usan (user_entitlements, pro_trials), solo servicios push conocidos, las 10 más recientes. Solo service_role. Migración 20261212140000.';
revoke all on function public.push_targets_for_license(text) from public, anon, authenticated;
grant execute on function public.push_targets_for_license(text) to service_role;
