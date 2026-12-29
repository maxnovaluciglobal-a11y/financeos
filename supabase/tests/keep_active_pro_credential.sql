-- Prueba de 20261229120000: la app no puede dejar en nulo un Pro vigente. Corre en
-- la base LOCAL (scripts/test-db). Todo dentro de una transacción que se revierte.
begin;
create temp table kp (name text primary key, id uuid not null default gen_random_uuid(), h text) on commit drop;
grant select on kp to authenticated;
insert into kp (name) values ('prueba'), ('pago'), ('vencida'), ('revocada'), ('desactiva'), ('cambia'), ('otra');
update kp set h = encode(digest('FNOS-KEEP-' || name, 'sha256'), 'hex') where name <> 'prueba';
insert into auth.users (id, email, instance_id, aud, role, email_confirmed_at)
  select id, name || '-kp@t.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', now() from kp;
insert into public.licenses (key_hash, key_hash_v, plan, status, expires_at)
  select public.fnos_license_id(h), 2, 'pro', 'active', case when name = 'pago' then null else now() + interval '9 days' end
    from kp where h is not null;
insert into public.licenses (key_hash, key_hash_v, plan, status)
  values (public.fnos_license_id(encode(digest('FNOS-KEEP-nueva', 'sha256'), 'hex')), 2, 'pro', 'active');
insert into public.user_entitlements (user_id, plan, license_key)
  select id, 'pro', h from kp where h is not null and name <> 'otra';
update public.licenses set expires_at = now() - interval '1 day' where key_hash = (select public.fnos_license_id(h) from kp where name = 'vencida');
update public.licenses set status = 'revoked' where key_hash = (select public.fnos_license_id(h) from kp where name = 'revocada');

create or replace function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', id::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true) from kp where name = who
$$;
-- El mismo upsert que hace la app (setServerEntitlement).
create or replace function pg_temp.app_upsert(who text, p_plan text, p_key text) returns void language plpgsql as $$
begin
  perform pg_temp.login(who);
  set local role authenticated;
  insert into public.user_entitlements (user_id, plan, license_key, updated_at)
  values ((select id from kp where name = who), p_plan, p_key, now())
  on conflict (user_id) do update set plan = excluded.plan, license_key = excluded.license_key, updated_at = excluded.updated_at;
  reset role;
end $$;
create or replace function pg_temp.ent(who text) returns text language sql as $$
  select coalesce((select plan || ':' || (license_key is not null) from public.user_entitlements where user_id = (select id from kp where name = who)), 'sin fila')
$$;

-- 1. Empezar la prueba y que la app guarde «Starter» justo después (pantalla de planes).
select pg_temp.login('prueba');
set local role authenticated;
do $$ begin assert (public.start_pro_trial())->>'ok' = 'true', 'empieza la prueba'; end $$;
reset role;
select pg_temp.app_upsert('prueba', 'starter', null);
select pg_temp.login('prueba');
set local role authenticated;
do $$ declare s jsonb := public.pro_trial_status(); begin
  assert s->>'active' = 'true' and s->>'license_key' is not null, 'la prueba sigue viva: ' || (s - 'license_key')::text;
end $$;
reset role;

select pg_temp.app_upsert('pago', 'starter', null);
select pg_temp.app_upsert('vencida', 'starter', null);
select pg_temp.app_upsert('revocada', 'starter', null);
select pg_temp.app_upsert('otra', 'starter', null);
select pg_temp.app_upsert('cambia', 'pro', encode(digest('FNOS-KEEP-nueva', 'sha256'), 'hex'));
select pg_temp.login('desactiva');
set local role authenticated;
delete from public.user_entitlements where user_id = (select id from kp where name = 'desactiva');
reset role;
do $$ begin
  assert pg_temp.ent('prueba') = 'pro:true', 'prueba: ' || pg_temp.ent('prueba');
  assert pg_temp.ent('pago') = 'pro:true', 'Pro pagado: ' || pg_temp.ent('pago');
  assert pg_temp.ent('vencida') = 'starter:false', 'vencida pasa a Starter: ' || pg_temp.ent('vencida');
  assert pg_temp.ent('revocada') = 'starter:false', 'revocada pasa a Starter: ' || pg_temp.ent('revocada');
  assert pg_temp.ent('otra') = 'starter:false', 'cuenta nueva elige Starter: ' || pg_temp.ent('otra');
  assert pg_temp.ent('desactiva') = 'sin fila', 'desactivar sigue borrando';
  assert (select license_key from public.user_entitlements where user_id = (select id from kp where name = 'cambia'))
         = encode(digest('FNOS-KEEP-nueva', 'sha256'), 'hex'), 'se puede cambiar por otra licencia válida';
end $$;

-- 2. El vencimiento (servidor) sigue cerrando la prueba.
update public.pro_trials set started_at = now() - interval '31 days', ends_at = now() - interval '1 minute' where user_id = (select id from kp where name = 'prueba');
select pg_temp.login('prueba');
set local role authenticated;
select public.pro_trial_status() is not null as cerrada;
reset role;
do $$ begin
  assert pg_temp.ent('prueba') = 'starter:false', 'la prueba vencida cierra: ' || pg_temp.ent('prueba');
  assert (select ended_at from public.pro_trials where user_id = (select id from kp where name = 'prueba')) is not null, 'queda terminada';
  assert not has_function_privilege('anon', 'public.fnos_own_pro_is_active()', 'execute'), 'anon no la llama';
  assert not has_function_privilege('authenticated', 'public.keep_active_pro_credential()', 'execute'), 'trigger sin permiso directo';
end $$;
rollback;
