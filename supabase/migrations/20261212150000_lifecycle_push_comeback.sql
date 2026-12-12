-- 20261212150000_lifecycle_push_comeback.sql
-- Aviso push de regreso a los 14 días sin abrir la app (decisión de Walter del
-- 12-dic-2026, antes de publicar push para Starter). Para cualquier cuenta con
-- una suscripción push activa, Starter o Pro.
--
-- Mismo criterio que el correo comeback_14 de lifecycle_emails_due (migración
-- 20261212130000), con los hitos de 20261212120000 (sin montos ni movimientos):
-- cargó al menos un movimiento (product_milestones 'first_tx') y su último día
-- de uso (app_activity_days) fue hace 14 a 21 días. Una vez por cuenta.
--   · Sin cuentas internas (private.is_internal_email).
--   · Respeta la baja de los correos de activación y regreso
--     (lifecycle_email_optout): quien pidió que no le escribamos para volver
--     tampoco recibe el aviso. No hace falta una baja propia del push: los
--     avisos son opt-in y apagarlos (Ajustes o el navegador) borra la
--     suscripción, así que no hay a quién mandarlo.
--   · No pide correo confirmado: el aviso va al navegador que la persona activó.
--
--   1. lifecycle_pushes: avisos ya enviados (cuenta, paso, fecha). Una fila por
--      cuenta y paso; on delete cascade con la cuenta.
--   2. lifecycle_pushes_due(now): una fila por cuenta y dispositivo que toca:
--      las suscripciones de la cuenta (user_id, migración 20261212140000) y las
--      de sus licencias sin cuenta anotada (filas de antes), solo servicios
--      push conocidos, 5 por cuenta, 200 cuentas por corrida.
--   3. lifecycle_push_claim / lifecycle_push_release: reclamar antes de mandar,
--      soltar si no llegó a ningún dispositivo (vuelve a intentarse al día
--      siguiente mientras siga en la ventana).
--   4. Cron diario 'lifecycle-push-daily' → send-lifecycle-push (x-cron-secret).
--
-- Solo service_role. Aditiva e idempotente.
-- Requiere 20261123000100, 20261212120000, 20261212130000 y 20261212140000.
-- Test: supabase/tests/lifecycle_push_comeback.sql.

-- 1. Registro de envíos.
create table if not exists public.lifecycle_pushes (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  step    text not null,
  sent_at timestamptz not null default now(),
  constraint lifecycle_pushes_step check (step in ('comeback_14')),
  constraint lifecycle_pushes_once unique (user_id, step)
);
comment on table public.lifecycle_pushes is
  'Embudo (12-dic-2026): avisos push de regreso ya enviados (cuenta, paso, fecha). Una vez por cuenta y paso. Migración 20261212150000.';
alter table public.lifecycle_pushes enable row level security;
revoke all on table public.lifecycle_pushes from public, anon, authenticated;
grant select, insert, delete on table public.lifecycle_pushes to service_role;

-- 2. A quién toca, con sus dispositivos.
create or replace function public.lifecycle_pushes_due(p_now timestamptz default now())
returns table (user_id uuid, lang text, step text, sub_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
  with due as (
    select u.id, nullif(u.raw_user_meta_data ->> 'lang', '') as lang, 'comeback_14'::text as step, u.created_at
      from auth.users u
     where (u.email is null or not private.is_internal_email(u.email))
       and not exists (select 1 from public.lifecycle_email_optout o where o.user_id = u.id)
       and not exists (select 1 from public.lifecycle_pushes p where p.user_id = u.id and p.step = 'comeback_14')
       and exists (select 1 from public.product_milestones m where m.user_id = u.id and m.event = 'first_tx')
       and (select max(a.day) from public.app_activity_days a where a.user_id = u.id)
             between (p_now at time zone 'utc')::date - 20 and (p_now at time zone 'utc')::date - 14
  ),
  subs as (
    select distinct d.id as user_id, d.lang, d.step, d.created_at as user_created,
           s.id as sub_id, s.endpoint, s.p256dh, s.auth, s.created_at
      from due d
      join public.push_subscriptions s
        on s.user_id = d.id
        or (s.user_id is null and s.key_hash in (
              select public.fnos_license_id(e.license_key)
                from public.user_entitlements e
               where e.user_id = d.id and e.license_key is not null))
     where public.push_endpoint_allowed(s.endpoint)
  ),
  ranked as (
    select x.*,
           row_number() over (partition by x.user_id order by x.created_at desc, x.sub_id) as rn,
           dense_rank() over (order by x.user_created, x.user_id) as ur
      from subs x
  )
  select r.user_id, r.lang, r.step, r.sub_id, r.endpoint, r.p256dh, r.auth
    from ranked r
   where r.rn <= 5 and r.ur <= 200
   order by r.ur, r.rn
$function$;
comment on function public.lifecycle_pushes_due(timestamptz) is
  'Aviso push de regreso: cuentas con primer movimiento y último día de uso hace 14 a 21 días, sin baja ni aviso previo, con sus suscripciones push (5 por cuenta, 200 cuentas). Solo service_role (send-lifecycle-push).';
revoke all on function public.lifecycle_pushes_due(timestamptz) from public, anon, authenticated;
grant execute on function public.lifecycle_pushes_due(timestamptz) to service_role;

-- 3. Reclamar (devuelve el id o null si otro proceso ya lo mandó) y soltar.
create or replace function public.lifecycle_push_claim(p_user_id uuid, p_step text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare v_id uuid;
begin
  insert into public.lifecycle_pushes (user_id, step) values (p_user_id, p_step)
  on conflict (user_id, step) do nothing
  returning id into v_id;
  return v_id;
end;
$function$;
revoke all on function public.lifecycle_push_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.lifecycle_push_claim(uuid, text) to service_role;

create or replace function public.lifecycle_push_release(p_user_id uuid, p_step text)
returns void
language sql
security definer
set search_path = ''
as $function$
  delete from public.lifecycle_pushes where user_id = p_user_id and step = p_step
$function$;
revoke all on function public.lifecycle_push_release(uuid, text) from public, anon, authenticated;
grant execute on function public.lifecycle_push_release(uuid, text) to service_role;

-- 4. Cron diario.
do $$ begin
  perform cron.unschedule('lifecycle-push-daily');
exception when others then null; end $$;

-- 16:07 UTC: 13:07 en Chile en verano, 10:07 en México, 17:07 en España y
-- Alemania. Fuera del horario tranquilo de los avisos (21 a 8 h) en América y
-- en Europa, y 50 minutos después del correo de las 15:17.
select cron.schedule(
  'lifecycle-push-daily',
  '7 16 * * *',
  $$
  select net.http_post(
    url := 'https://nelwgbcddwiaimzbcuas.supabase.co/functions/v1/send-lifecycle-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', coalesce(private.get_secret('cron_secret'), '')
    ),
    body := jsonb_build_object('mode', 'cron'),
    timeout_milliseconds := 30000
  );
  $$
);
