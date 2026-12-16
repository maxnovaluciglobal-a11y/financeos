-- 20261215120000_cron_health_first_seen.sql
-- Falsa alarma del 13-dic-2026: lifecycle-emails-daily (15:17 UTC) y
-- lifecycle-push-daily (16:07 UTC) se crearon el 12-dic de noche, después de su
-- horario de ese día. El aviso de las 15:03 UTC del 13-dic los marcó
-- 'never_ran' minutos antes de su primera corrida (13-dic 15:17, HTTP 200).
--
-- cron.job no guarda cuándo se creó un job. Ahora cron_health_snapshot() anota
-- la primera vez que ve cada jobid en private.cron_job_seen (y borra los que ya
-- no existen; un cron.unschedule + schedule da jobid nuevo y cuenta como nuevo).
-- cron-health-alert llama al snapshot antes de leer la vista, así que un job
-- creado el mismo día ya está anotado cuando se revisa.
--
-- 'never_ran' (ok = false) solo si el job lleva registrado más que su intervalo
-- esperado + la misma tolerancia que 'overdue' (greatest(intervalo/4, 10 min))
-- sin ninguna corrida. Un diario que no corre nunca se avisa al día siguiente
-- de su primer horario perdido. Los semanales y mensuales siguen como en
-- 20261020070000 (sin corridas = ok; 'overdue' los cubre después).
--
-- La vista no es security_invoker (dueño postgres), igual que el snapshot
-- (security definer): la tabla privada no necesita grants para nadie.
-- Misma lista de columnas en la vista. Idempotente.

create table if not exists private.cron_job_seen (
  jobid         bigint primary key,
  jobname       text not null,
  first_seen_at timestamptz not null default now()
);
comment on table private.cron_job_seen is
  'Monitoreo (15-dic-2026): primera vez que cron_health_snapshot() vio cada job de pg_cron. Da el período de gracia de never_ran.';
alter table private.cron_job_seen enable row level security;
revoke all on table private.cron_job_seen from public, anon, authenticated, service_role;

-- Los jobs de hoy cuentan como vistos ahora: si alguno nunca corrió, se avisa
-- recién cuando pase su intervalo (ninguno estaba así al 15-dic).
insert into private.cron_job_seen (jobid, jobname)
select j.jobid, j.jobname from cron.job j
on conflict (jobid) do nothing;

create or replace function public.cron_health_snapshot()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
  v_uptime_job bigint;
begin
  insert into private.cron_job_seen (jobid, jobname)
  select j.jobid, j.jobname from cron.job j
  on conflict (jobid) do nothing;
  delete from private.cron_job_seen s
   where not exists (select 1 from cron.job j where j.jobid = s.jobid);

  select jobid into v_uptime_job from cron.job where jobname = 'uptime-check' limit 1;

  insert into public.cron_http_log
    (request_id, jobid, jobname, run_started_at, status_code, timed_out, error_msg, content_head, responded_at)
  select r.id,
         coalesce(case when t.id is not null then v_uptime_job end, m.jobid),
         coalesce(case when t.id is not null then 'uptime-check' end, m.jobname),
         coalesce(t.ran_at, m.start_time),
         r.status_code,
         r.timed_out,
         left(r.error_msg, 300),
         left(r.content, 300),
         r.created
  from net._http_response r
  left join public.uptime_ticks t on t.alert_request_id = r.id
  left join lateral (
    select d.jobid, j.jobname, d.start_time
    from cron.job_run_details d
    join cron.job j on j.jobid = d.jobid
    where t.id is null
      and j.command ~ 'net\.http_(post|get)'
      and d.start_time <= r.created + interval '1 second'
      and r.created <= coalesce(d.end_time, d.start_time) + interval '60 seconds'
    order by d.start_time desc
    limit 1
  ) m on true
  where not exists (select 1 from public.cron_http_log l where l.request_id = r.id)
    and not exists (select 1 from public.uptime_checks c where c.request_id = r.id)
  on conflict (request_id) do nothing;
  get diagnostics v_inserted = row_count;

  delete from public.cron_http_log where responded_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '30 days';

  return v_inserted;
end;
$$;
revoke all on function public.cron_health_snapshot() from public, anon, authenticated;
grant execute on function public.cron_health_snapshot() to service_role;

create or replace view public.cron_health as
with last_run as (
  select distinct on (d.jobid) d.jobid, d.start_time, d.end_time, d.status, d.return_message
  from cron.job_run_details d
  order by d.jobid, d.start_time desc
),
last_http as (
  select distinct on (l.jobid) l.jobid, l.status_code, l.timed_out, l.error_msg, l.responded_at, l.run_started_at
  from public.cron_http_log l
  where l.jobid is not null
  order by l.jobid, l.responded_at desc
),
base as (
  select j.jobid,
         j.jobname,
         j.schedule,
         j.active,
         (j.command ~ 'net\.http_(post|get)' or j.jobname = 'uptime-check') as uses_http,
         public.cron_expected_interval(j.schedule) as expected_interval,
         lr.start_time as last_run_at,
         lr.status as last_run_status,
         left(lr.return_message, 200) as last_run_message,
         lh.status_code as last_http_status,
         lh.timed_out as last_http_timed_out,
         left(lh.error_msg, 200) as last_http_error,
         lh.responded_at as last_http_at,
         (lh.responded_at is not null and lr.start_time is not null
           and lh.responded_at >= lr.start_time - interval '1 second') as http_is_from_last_run,
         s.first_seen_at
  from cron.job j
  left join last_run lr on lr.jobid = j.jobid
  left join last_http lh on lh.jobid = j.jobid
  left join private.cron_job_seen s on s.jobid = j.jobid
),
graded as (
  select b.*,
         greatest(b.expected_interval / 4, interval '10 minutes') as grace,
         (b.last_run_at is null and b.expected_interval < interval '7 days'
           and b.first_seen_at is not null
           and now() - b.first_seen_at > b.expected_interval + greatest(b.expected_interval / 4, interval '10 minutes')) as never_ran
  from base b
)
select jobid,
       jobname,
       schedule,
       active,
       uses_http,
       expected_interval,
       last_run_at,
       last_run_status,
       last_run_message,
       last_http_status,
       last_http_timed_out,
       last_http_error,
       last_http_at,
       http_is_from_last_run,
       (last_run_at is not null and now() - last_run_at > expected_interval + grace) as overdue,
       case
         when not active then 'paused'
         when never_ran then 'never_ran'
         when last_run_at is null then null
         when now() - last_run_at > expected_interval + grace then 'overdue'
         when last_run_status = 'failed' then 'sql_failed'
         when last_run_status = 'running' and now() - last_run_at > interval '15 minutes' then 'stuck_running'
         when uses_http and not http_is_from_last_run and now() - last_run_at > interval '2 minutes' then 'no_http_response'
         when uses_http and http_is_from_last_run and coalesce(last_http_timed_out, false) then 'http_timeout'
         when uses_http and http_is_from_last_run and (last_http_status is null or last_http_status < 200 or last_http_status > 299) then 'http_error'
         else null
       end as problem,
       case
         when not active then true
         when last_run_at is null then not never_ran
         when now() - last_run_at > expected_interval + grace then false
         when last_run_status = 'failed' then false
         when last_run_status = 'running' and now() - last_run_at > interval '15 minutes' then false
         when uses_http and not http_is_from_last_run and now() - last_run_at > interval '2 minutes' then false
         when uses_http and http_is_from_last_run and (coalesce(last_http_timed_out, false) or last_http_status is null or last_http_status < 200 or last_http_status > 299) then false
         else true
       end as ok
from graded;
revoke all on public.cron_health from public, anon, authenticated;
grant select on public.cron_health to service_role;
