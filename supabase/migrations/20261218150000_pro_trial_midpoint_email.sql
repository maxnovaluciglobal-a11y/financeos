-- Correo de mitad de la prueba sin tarjeta: con la prueba de 30 días
-- (20261218120000) el paso 'day10' salía el día 10, con ~20 días por delante.
-- Ahora sale cuando faltan 10 días o menos (día 20 de 30). Decisión de Walter,
-- 18-dic-2026. Copia de pro_trial_emails_due() de 20261126000000_reverse_trial.sql
-- con un solo cambio en la condición de 'day10'; mismos revoke/grant.

create or replace function public.pro_trial_emails_due(p_now timestamptz default now())
returns table (user_id uuid, email text, lang text, step text, started_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select t.user_id, u.email, nullif(u.raw_user_meta_data ->> 'lang', ''), s.step, t.started_at, t.ends_at
    from public.pro_trials t
    join auth.users u on u.id = t.user_id
   cross join lateral (values
     -- Al empezar: dentro de los 2 días (un cron caído no manda bienvenidas viejas).
     ('welcome', t.ended_at is null and t.converted_at is null and t.ends_at > p_now
                 and t.started_at <= p_now and t.started_at > p_now - interval '2 days'),
     -- Mitad de la prueba ('day10' por compatibilidad): desde 10 días después del
     -- inicio y cuando faltan 10 días o menos. Prueba de 30 días → día 20; las de
     -- 14 días que siguen en curso → día 10, como antes.
     ('day10',   t.ended_at is null and t.converted_at is null and t.ends_at > p_now
                 and t.started_at <= p_now - interval '10 days'
                 and t.ends_at <= p_now + interval '10 days'),
     -- Al terminar sin compra, dentro de los 7 días.
     ('ended',   t.converted_at is null
                 and (t.ended_at is not null or t.ends_at <= p_now)
                 and coalesce(t.ended_at, t.ends_at) > p_now - interval '7 days')
   ) as s(step, due)
   where s.due
     and u.email is not null and u.email_confirmed_at is not null
     and not exists (select 1 from public.pro_trial_emails e where e.user_id = t.user_id and e.step = s.step)
   order by t.started_at
   limit 200
$function$;
comment on function public.pro_trial_emails_due(timestamptz) is
  'D3: correos de la prueba sin tarjeta que tocan ahora (welcome/mitad «day10»: faltan ≤10 días/ended) y no se mandaron. Solo service_role (send-pro-trial-email).';
revoke all on function public.pro_trial_emails_due(timestamptz) from public, anon, authenticated;
grant execute on function public.pro_trial_emails_due(timestamptz) to service_role;
