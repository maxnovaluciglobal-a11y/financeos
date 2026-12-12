-- 20261212160000_lifecycle_push_day17.sql
-- El aviso push de regreso pasa del día 14 al día 17 sin abrir la app (decisión de
-- Walter del 12-dic-2026). El correo de regreso sigue el día 14: así quien tiene
-- correo y push no recibe los dos el mismo día, y el push queda como segundo
-- recordatorio si el correo no lo trajo de vuelta. Solo cambia la ventana de
-- lifecycle_pushes_due (último día de uso hace 17 a 20 días); el paso se sigue
-- llamando 'comeback_14' porque es el valor que acepta lifecycle_pushes.
-- Idempotente. Test: supabase/tests/lifecycle_push_comeback.sql.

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
             between (p_now at time zone 'utc')::date - 20 and (p_now at time zone 'utc')::date - 17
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
  'Aviso push de regreso: cuentas con primer movimiento y último día de uso hace 17 a 20 días (el correo de regreso va el día 14), sin baja ni aviso previo, con sus suscripciones push (5 por cuenta, 200 cuentas). Solo service_role (send-lifecycle-push).';
revoke all on function public.lifecycle_pushes_due(timestamptz) from public, anon, authenticated;
grant execute on function public.lifecycle_pushes_due(timestamptz) to service_role;
