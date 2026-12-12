-- 20261212120000_product_events_and_nps_score.sql
-- Embudo de bienvenida (decisión de Walter del 12-dic-2026; diagnóstico en
-- 01 - Estrategia e Inversion/2026-12-12-embudo-bienvenida-y-feedback.md).
--
-- 1. Medir activación y uso SIN datos personales (PRD-1 de la auditoría 360):
--    - product_milestones: hitos una vez por cuenta (primer movimiento,
--      Primeros pasos completo, primer archivo importado). Solo id de cuenta,
--      nombre del hito y fecha: nunca montos, categorías ni textos.
--    - app_activity_days: un día por cuenta en que se abrió la app con sesión
--      (igual que invest_activity_days de Invest). Se borra a los 400 días.
--    - track_event(p_event): la única forma de escribir, con la sesión de la
--      propia cuenta (auth.uid()). 'invest_active' además anota el día en
--      invest_activity_days: así el módulo Inversiones de la app cuenta para
--      los usuarios activos por semana de Inversiones (opción A del 12-dic).
-- 2. NPS: nps_answers guarda ahora el puntaje (0-10), no el comentario.
--    nps_claim gana p_score con valor por defecto: la versión desplegada de
--    send-feedback, que manda solo p_user_id, sigue funcionando.
-- 3. funnel_report_metrics suma: usaron (abrieron la app), primer_movimiento
--    (de las altas de la semana), inversiones (activas en Inversiones, app o
--    Invest), nps (promedio) y nps_respuestas.
-- 4. Apaga los dos crons de la prueba CON tarjeta, que ya no se vende
--    (12-dic: 0 licencias de prueba con suscripción activas, 0 filas en
--    trial_activation_emails): fnos-push-trial-reminders y
--    trial-activation-daily. Las funciones quedan: si vuelve la prueba con
--    tarjeta, se reprograman con sus migraciones (20261031000000 y 20261020030000).
--
-- Borrado de cuenta: las tablas nuevas cuelgan de auth.users con on delete
-- cascade. Aditiva e idempotente. Test: supabase/tests/product_events.sql.

-- ── 1. Hitos y días de uso ───────────────────────────────────────────────────
create table if not exists public.product_milestones (
  user_id uuid not null references auth.users(id) on delete cascade,
  event   text not null,
  at      timestamptz not null default now(),
  primary key (user_id, event),
  constraint product_milestones_event check (event in ('first_tx', 'first_steps_done', 'import_done'))
);
comment on table public.product_milestones is
  'Embudo (12-dic-2026): hitos una vez por cuenta. Sin montos, categorías ni textos. Solo escribe track_event; solo lee service_role.';
alter table public.product_milestones enable row level security;
revoke all on table public.product_milestones from public, anon, authenticated;
grant select, insert, delete on table public.product_milestones to service_role;

create table if not exists public.app_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default ((now() at time zone 'utc')::date),
  primary key (user_id, day)
);
comment on table public.app_activity_days is
  'Embudo (12-dic-2026): un día (UTC) por cuenta en que se abrió la app con sesión. Se borra a los 400 días. Solo escribe track_event; solo lee service_role.';
create index if not exists app_activity_days_day_idx on public.app_activity_days (day);
alter table public.app_activity_days enable row level security;
revoke all on table public.app_activity_days from public, anon, authenticated;
grant select, insert, delete on table public.app_activity_days to service_role;

create or replace function public.track_event(p_event text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;
  if p_event = 'active' then
    insert into public.app_activity_days (user_id) values (v_uid) on conflict do nothing;
  elsif p_event = 'invest_active' then
    insert into public.app_activity_days (user_id) values (v_uid) on conflict do nothing;
    insert into public.invest_activity_days (user_id) values (v_uid) on conflict do nothing;
  elsif p_event in ('first_tx', 'first_steps_done', 'import_done') then
    insert into public.product_milestones (user_id, event) values (v_uid, p_event) on conflict do nothing;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_event');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.track_event(text) from public, anon, authenticated;
grant execute on function public.track_event(text) to authenticated, service_role;

create or replace function public.purge_old_activity_days()
returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (delete from public.app_activity_days where day < (now() at time zone 'utc')::date - 400 returning 1)
  select count(*)::integer from d
$$;
revoke all on function public.purge_old_activity_days() from public, anon, authenticated;
grant execute on function public.purge_old_activity_days() to service_role;

do $$ begin
  perform cron.unschedule('activity-days-purge-monthly');
exception when others then null; end $$;
select cron.schedule('activity-days-purge-monthly', '29 6 1 * *', 'select public.purge_old_activity_days()');

-- ── 2. NPS con puntaje ───────────────────────────────────────────────────────
alter table public.nps_answers add column if not exists score smallint;
do $$ begin
  alter table public.nps_answers add constraint nps_answers_score_range check (score is null or score between 0 and 10);
exception when duplicate_object then null; end $$;
comment on table public.nps_answers is
  'PRD-5: cuentas que respondieron el NPS automático (una vez por cuenta) y su puntaje 0-10 (desde el 12-dic-2026). Sin el comentario, que va por correo a soporte.';

drop function if exists public.nps_claim(uuid);
create or replace function public.nps_claim(p_user_id uuid, p_score integer default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_user_id is null or (p_score is not null and (p_score < 0 or p_score > 10)) then
    return jsonb_build_object('ok', false, 'error', 'bad_args');
  end if;
  insert into public.nps_answers (user_id, score) values (p_user_id, p_score)
  on conflict (user_id) do nothing;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'already_answered');
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.nps_claim(uuid, integer) from public, anon, authenticated;
grant execute on function public.nps_claim(uuid, integer) to service_role;

-- ── 3. Informe semanal ───────────────────────────────────────────────────────
create or replace function public.funnel_report_metrics(p_week_start date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as (
    select (p_week_start::timestamp at time zone 'UTC') as d0
  ), r as (
    select (select d0 from w) as d0, (select d0 from w) + interval '7 days' as d1
  )
  select jsonb_build_object(
    'visitas', null,
    'altas', (select count(*) from auth.users u, r
               where u.created_at >= r.d0 and u.created_at < r.d1 and not private.is_internal_email(u.email)),
    'activas', (select count(*) from auth.users u, r
                 where u.last_sign_in_at >= r.d0 and u.last_sign_in_at < r.d1 and not private.is_internal_email(u.email)),
    -- Desde el 12-dic-2026: abrieron la app con sesión al menos un día de la semana.
    'usaron', (select count(distinct a.user_id) from public.app_activity_days a join auth.users u on u.id = a.user_id
                where a.day >= p_week_start and a.day < p_week_start + 7 and not private.is_internal_email(u.email)),
    -- De las altas de la semana, cuántas ya cargaron su primer movimiento.
    'primer_movimiento', (select count(*) from auth.users u, r
                where u.created_at >= r.d0 and u.created_at < r.d1 and not private.is_internal_email(u.email)
                  and exists (select 1 from public.product_milestones m where m.user_id = u.id and m.event = 'first_tx')),
    'primeros_pasos', (select count(*) from public.product_milestones m join auth.users u on u.id = m.user_id, r
                where m.event = 'first_steps_done' and m.at >= r.d0 and m.at < r.d1 and not private.is_internal_email(u.email)),
    -- Inversiones: módulo de la app o invest.moyiq.app (opción A del 12-dic).
    'inversiones', (select count(distinct a.user_id) from public.invest_activity_days a join auth.users u on u.id = a.user_id
                where a.day >= p_week_start and a.day < p_week_start + 7 and not private.is_internal_email(u.email)),
    'nps', (select round(avg(n.score)::numeric, 1) from public.nps_answers n join auth.users u on u.id = n.user_id, r
                where n.score is not null and n.answered_at >= r.d0 and n.answered_at < r.d1 and not private.is_internal_email(u.email)),
    'nps_respuestas', (select count(*) from public.nps_answers n join auth.users u on u.id = n.user_id, r
                where n.score is not null and n.answered_at >= r.d0 and n.answered_at < r.d1 and not private.is_internal_email(u.email)),
    'pruebas', (select count(*) from public.licenses l, r
                 where l.is_trial and l.stripe_subscription_id is not null
                   and l.created_at >= r.d0 and l.created_at < r.d1 and not private.is_internal_email(l.email)),
    'pruebas_sin_tarjeta', (select count(*) from public.licenses l, r
                 where l.is_trial and l.stripe_subscription_id is null
                   and l.created_at >= r.d0 and l.created_at < r.d1 and not private.is_internal_email(l.email)),
    'pagos', (select count(*) from public.licenses l, r
               where not private.is_internal_email(l.email)
                 and coalesce(l.plan, '') <> 'starter'
                 and ((not l.is_trial and l.status = 'active' and l.created_at >= r.d0 and l.created_at < r.d1)
                      or (l.is_trial and l.status = 'active' and l.trial_ends_at >= r.d0 and l.trial_ends_at < r.d1
                          and l.expires_at > l.trial_ends_at + interval '1 day'))),
    'bajas', (select count(*) from public.cancellation_requests c, r
               where c.created_at >= r.d0 and c.created_at < r.d1 and not private.is_internal_email(c.email))
  )
$$;
revoke all on function public.funnel_report_metrics(date) from public, anon, authenticated;
grant execute on function public.funnel_report_metrics(date) to service_role;

-- ── 4. Crons de la prueba con tarjeta ────────────────────────────────────────
do $$ begin
  perform cron.unschedule('fnos-push-trial-reminders');
exception when others then null; end $$;
do $$ begin
  perform cron.unschedule('trial-activation-daily');
exception when others then null; end $$;
