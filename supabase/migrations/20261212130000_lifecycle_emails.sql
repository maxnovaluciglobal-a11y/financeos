-- 20261212130000_lifecycle_emails.sql
-- Correos de activación y de regreso (decisión de Walter del 12-dic-2026,
-- propuestas 4 y 8 de 01 - Estrategia e Inversion/2026-12-12-embudo-bienvenida-y-feedback.md).
--
-- Los decide la base con los hitos de 20261212120000 (nunca con montos ni
-- movimientos) y los manda send-lifecycle-email una vez por día:
--   activation_1 : cuenta creada hace 1 a 3 días y sin primer movimiento.
--   activation_3 : hace 3 a 6 días, sin primer movimiento (importar el banco).
--   activation_7 : hace 7 a 10 días, sin primer movimiento (qué te frenó).
--   comeback_14  : cargó al menos un movimiento y su último día de uso fue
--                  hace 14 a 21 días. Una vez por cuenta.
-- Solo cuentas con el correo confirmado, no internas, sin baja, y creadas desde
-- el 12-dic-2026 para los de activación (las cuentas viejas no tienen el hito
-- first_tx hasta que abren la versión nueva: no se les escribe por error).
-- Son correos de servicio sobre la cuenta que la persona abrió (cómo empezar),
-- sin precios ni ofertas; igual llevan baja con un clic (lead-unsubscribe,
-- t=lifecycle) y la baja vale para todos los pasos.
--
-- Idempotencia: cada correo se reclama (una fila por cuenta y paso) antes de
-- mandarlo y se suelta si Resend falla. Borrado de cuenta: on delete cascade.
-- Aditiva e idempotente. Test: supabase/tests/lifecycle_emails.sql.

create table if not exists public.lifecycle_emails (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  step    text not null,
  sent_at timestamptz not null default now(),
  constraint lifecycle_emails_step check (step in ('activation_1', 'activation_3', 'activation_7', 'comeback_14')),
  constraint lifecycle_emails_once unique (user_id, step)
);
comment on table public.lifecycle_emails is
  'Embudo (12-dic-2026): correos de activación y de regreso ya enviados (cuenta, paso, fecha). El id es la credencial de la baja.';
alter table public.lifecycle_emails enable row level security;
revoke all on table public.lifecycle_emails from public, anon, authenticated;
grant select, insert, delete on table public.lifecycle_emails to service_role;

create table if not exists public.lifecycle_email_optout (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
comment on table public.lifecycle_email_optout is
  'Embudo (12-dic-2026): cuentas que se dieron de baja de los correos de activación y de regreso.';
alter table public.lifecycle_email_optout enable row level security;
revoke all on table public.lifecycle_email_optout from public, anon, authenticated;
grant select, insert, delete on table public.lifecycle_email_optout to service_role;

create or replace function public.lifecycle_emails_due(p_now timestamptz default now())
returns table (user_id uuid, email text, lang text, step text)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select u.id, u.email, nullif(u.raw_user_meta_data ->> 'lang', '') as lang, u.created_at,
           exists (select 1 from public.product_milestones m where m.user_id = u.id and m.event = 'first_tx') as has_tx,
           (select max(a.day) from public.app_activity_days a where a.user_id = u.id) as last_day
      from auth.users u
     where u.email is not null and u.email_confirmed_at is not null
       and not private.is_internal_email(u.email)
       and not exists (select 1 from public.lifecycle_email_optout o where o.user_id = u.id)
  )
  select b.id, b.email, b.lang, s.step
    from base b
   cross join lateral (values
     ('activation_1', not b.has_tx and b.created_at >= timestamptz '2026-12-12 00:00:00+00'
                      and b.created_at <= p_now - interval '1 day'  and b.created_at > p_now - interval '3 days'),
     ('activation_3', not b.has_tx and b.created_at >= timestamptz '2026-12-12 00:00:00+00'
                      and b.created_at <= p_now - interval '3 days' and b.created_at > p_now - interval '6 days'),
     ('activation_7', not b.has_tx and b.created_at >= timestamptz '2026-12-12 00:00:00+00'
                      and b.created_at <= p_now - interval '7 days' and b.created_at > p_now - interval '10 days'),
     ('comeback_14',  b.has_tx and b.last_day is not null
                      and b.last_day <= (p_now at time zone 'utc')::date - 14
                      and b.last_day >  (p_now at time zone 'utc')::date - 21)
   ) as s(step, due)
   where s.due
     and not exists (select 1 from public.lifecycle_emails e where e.user_id = b.id and e.step = s.step)
   order by b.created_at
   limit 200
$$;
revoke all on function public.lifecycle_emails_due(timestamptz) from public, anon, authenticated;
grant execute on function public.lifecycle_emails_due(timestamptz) to service_role;

-- Reclamar: devuelve el id de la fila (va en el enlace de baja) o null si otro
-- proceso ya lo mandó. Soltar: si el envío falló.
create or replace function public.lifecycle_email_claim(p_user_id uuid, p_step text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.lifecycle_emails (user_id, step) values (p_user_id, p_step)
  on conflict (user_id, step) do nothing
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.lifecycle_email_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.lifecycle_email_claim(uuid, text) to service_role;

create or replace function public.lifecycle_email_release(p_user_id uuid, p_step text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.lifecycle_emails where user_id = p_user_id and step = p_step
$$;
revoke all on function public.lifecycle_email_release(uuid, text) from public, anon, authenticated;
grant execute on function public.lifecycle_email_release(uuid, text) to service_role;

-- Baja: el id de cualquier correo enviado da de baja a la cuenta de todos los pasos.
create or replace function public.unsubscribe_lifecycle_email(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid;
begin
  select user_id into v_user from public.lifecycle_emails where id = p_id;
  if v_user is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.lifecycle_email_optout (user_id) values (v_user) on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.unsubscribe_lifecycle_email(uuid) from public, anon, authenticated;
-- anon-ok: baja con un clic desde el correo, sin sesión: el uuid del envío es la credencial, igual que unsubscribe_trial_activation
grant execute on function public.unsubscribe_lifecycle_email(uuid) to anon, authenticated, service_role;

do $$ begin
  perform cron.unschedule('lifecycle-emails-daily');
exception when others then null; end $$;

-- 15:17 UTC = 12:17 en Chile en verano (11:17 en invierno).
select cron.schedule(
  'lifecycle-emails-daily',
  '17 15 * * *',
  $$
  select net.http_post(
    url := 'https://nelwgbcddwiaimzbcuas.supabase.co/functions/v1/send-lifecycle-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', coalesce(private.get_secret('cron_secret'), '')
    ),
    body := jsonb_build_object('mode', 'cron'),
    timeout_milliseconds := 30000
  );
  $$
);
