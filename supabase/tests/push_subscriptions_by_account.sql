-- Suscripciones push por cuenta (migración 20261212140000): Starter web sin
-- licencia, la cuenta anotada en las de licencia, destinos de send-push y
-- borrado en cascada con la cuenta.
-- Solo en la base local de prueba (scripts/test-db); todo termina en ROLLBACK.
begin;

do $$
declare
  s uuid := gen_random_uuid();   -- Starter, sin licencia
  p uuid := gen_random_uuid();   -- Pro con licencia
  o uuid := gen_random_uuid();   -- otra cuenta
  hp text := encode(digest('FNOS-ACCT-PUSH-PRO1', 'sha256'), 'hex');
begin
  insert into auth.users (id, email, instance_id, aud, role) values
    (s, 'push-starter@t.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (p, 'push-pro@t.local',     '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (o, 'push-other@t.local',   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  insert into public.licenses (key_hash, plan, status, email) values (public.fnos_license_id(hp), 'pro', 'active', 'push-pro@t.local');
  insert into public.user_entitlements (user_id, plan, license_key) values (p, 'pro', hp);
  perform set_config('test.s', s::text, true);
  perform set_config('test.p', p::text, true);
  perform set_config('test.o', o::text, true);
  perform set_config('test.hp', hp, true);
end
$$;

-- 1. Starter guarda su suscripción sin licencia.
set local role authenticated;
do $$
declare r jsonb; k text := repeat('B', 87); au text := repeat('a', 22);
begin
  -- Sin sesión: no guarda nada.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/s-0', k, au);
  assert r->>'error' = 'no_session', format('sin sesión: %s', r);

  -- Sesión anónima: tampoco.
  perform set_config('request.jwt.claim.sub', current_setting('test.s'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.s'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/s-0', k, au);
  assert r->>'error' = 'no_session', format('anónima: %s', r);

  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.s'), 'role', 'authenticated')::text, true);
  r := public.save_account_push_subscription('https://attacker.example/hook', k, au);
  assert r->>'error' = 'bad_endpoint', format('endpoint propio: %s', r);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/x', 'no base64!', au);
  assert r->>'error' = 'bad_endpoint', format('p256dh inválido: %s', r);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/x', k, null);
  assert r->>'error' = 'bad_args', format('auth null: %s', r);
  begin
    perform 1 from public.push_subscriptions limit 1;
    raise exception 'FALLA: authenticated leyó push_subscriptions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.push_targets_for_license('x');
    raise exception 'FALLA: authenticated ejecutó push_targets_for_license';
  exception when insufficient_privilege then null;
  end;
  -- Tope de 10 por cuenta: se van las más viejas.
  for i in 1..12 loop
    r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/s-' || i, k, au);
    assert (r->>'ok')::boolean, format('alta %s: %s', i, r);
  end loop;
end
$$;
reset role;

do $$
declare n int; eps text;
begin
  select count(*), string_agg(replace(endpoint, 'https://fcm.googleapis.com/fcm/send/', ''), ',' order by created_at)
    into n, eps from public.push_subscriptions where user_id = current_setting('test.s')::uuid;
  assert n = 10, format('quedaron %s suscripciones de la cuenta (esperado 10)', n);
  assert eps = 's-3,s-4,s-5,s-6,s-7,s-8,s-9,s-10,s-11,s-12', format('no se fueron las más viejas: %s', eps);
  assert not exists (select 1 from public.push_subscriptions where user_id = current_setting('test.s')::uuid and key_hash is not null),
    'una suscripción Starter quedó con licencia';
end
$$;

-- 2. Con licencia: save_push_subscription anota la cuenta; la misma cuenta sin
--    licencia vuelve a guardar el endpoint y pierde la licencia; otra cuenta
--    que guarda el mismo endpoint se lo lleva.
set local role authenticated;
do $$
declare r jsonb; k text := repeat('B', 87); au text := repeat('a', 22);
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.p'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.p'), 'role', 'authenticated')::text, true);
  r := public.save_push_subscription(current_setting('test.hp'), 'https://fcm.googleapis.com/fcm/send/p-1', k, au);
  assert (r->>'ok')::boolean, format('con licencia: %s', r);
  r := public.save_push_subscription(current_setting('test.hp'), 'https://fcm.googleapis.com/fcm/send/p-2', k, au);
  assert (r->>'ok')::boolean, format('con licencia 2: %s', r);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/p-2', k, au);
  assert (r->>'ok')::boolean, format('p-2 sin licencia: %s', r);

  perform set_config('request.jwt.claim.sub', current_setting('test.o'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.o'), 'role', 'authenticated')::text, true);
  r := public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/s-12', k, au);
  assert (r->>'ok')::boolean, format('otra cuenta: %s', r);
end
$$;
reset role;

do $$
begin
  assert (select user_id = current_setting('test.p')::uuid and key_hash = public.fnos_license_id(current_setting('test.hp'))
            from public.push_subscriptions where endpoint like '%/p-1'), 'p-1 sin la cuenta o sin la licencia';
  assert (select user_id = current_setting('test.p')::uuid and key_hash is null
            from public.push_subscriptions where endpoint like '%/p-2'), 'p-2 no pasó a sin licencia';
  assert (select user_id = current_setting('test.o')::uuid and key_hash is null
            from public.push_subscriptions where endpoint like '%/s-12'), 's-12 no pasó a la otra cuenta';
  -- Una fila sin dueño no entra.
  begin
    insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth)
    values (null, null, 'https://fcm.googleapis.com/fcm/send/orphan', 'p', 'k');
    raise exception 'FALLA: entró una suscripción sin licencia ni cuenta';
  exception when check_violation then null;
  end;
end
$$;

-- 3. Destinos de send-push: la licencia y las cuentas que la usan.
do $$
declare hs text := encode(digest('FNOS-ACCT-PUSH-TRL1', 'sha256'), 'hex');
begin
  -- La Starter empieza la prueba: licencia de prueba en pro_trials y user_entitlements.
  insert into public.licenses (key_hash, plan, status, email, is_trial, trial_ends_at, expires_at)
  values (public.fnos_license_id(hs), 'pro', 'active', 'push-starter@t.local', true, now() + interval '2 days', now() + interval '2 days');
  insert into public.pro_trials (user_id, key_hash, started_at, ends_at)
  values (current_setting('test.s')::uuid, public.fnos_license_id(hs), now() - interval '12 days', now() + interval '2 days');
  insert into public.user_entitlements (user_id, plan, license_key) values (current_setting('test.s')::uuid, 'pro', hs);
  -- Una fila vieja fuera de la lista de servicios push.
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth, created_at)
  values (null, current_setting('test.s')::uuid, 'https://attacker.example/old-row', 'p', 'k', clock_timestamp() + interval '1 hour');
  perform set_config('test.hs', public.fnos_license_id(hs), true);
end
$$;
set local role service_role;
do $$
declare n int; eps text;
begin
  -- La Starter (ahora en prueba): sus 9 filas sin licencia (s-12 pasó a la otra cuenta), sin la de attacker.
  select count(*), string_agg(replace(endpoint, 'https://fcm.googleapis.com/fcm/send/', ''), ',' order by endpoint)
    into n, eps from public.push_targets_for_license(current_setting('test.hs'));
  assert n = 9, format('destinos de la prueba: %s (%s), esperado 9', n, eps);
  assert eps not like '%attacker%', 'devolvió un endpoint fuera de la lista';
  assert eps not like '%s-12%' and eps not like '%p-%', format('devolvió filas de otra cuenta: %s', eps);

  -- Pro: p-1 (por licencia) y p-2 (por la cuenta, ya sin licencia).
  select count(*), string_agg(replace(endpoint, 'https://fcm.googleapis.com/fcm/send/', ''), ',' order by endpoint)
    into n, eps from public.push_targets_for_license(public.fnos_license_id(current_setting('test.hp')));
  assert n = 2 and eps = 'p-1,p-2', format('destinos de la licencia Pro: %s', eps);

  assert (select count(*) from public.push_targets_for_license(null)) = 0, 'null devolvió filas';
  assert (select count(*) from public.push_targets_for_license('no-existe')) = 0, 'una licencia inexistente devolvió filas';
end
$$;
reset role;

-- Tope de 10 destinos aunque la cuenta y la licencia sumen más.
do $$
begin
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth)
  select current_setting('test.hs'), null, 'https://fcm.googleapis.com/fcm/send/t-' || i, 'p', 'k' from generate_series(1, 5) i;
  assert (select count(*) from public.push_targets_for_license(current_setting('test.hs'))) = 10, 'pasó el tope de 10 destinos';
end
$$;

-- 4. anon no ejecuta nada de esto.
set local role anon;
do $$
begin
  begin
    perform public.save_account_push_subscription('https://fcm.googleapis.com/fcm/send/z', repeat('B', 87), repeat('a', 22));
    raise exception 'FALLA: anon ejecutó save_account_push_subscription';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.push_targets_for_license('x');
    raise exception 'FALLA: anon ejecutó push_targets_for_license';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

-- 5. Borrar la cuenta borra sus suscripciones sin licencia.
do $$
begin
  delete from public.user_entitlements where user_id = current_setting('test.o')::uuid;
  delete from auth.users where id = current_setting('test.o')::uuid;
  assert not exists (select 1 from public.push_subscriptions where endpoint like '%/s-12'), 'quedó la suscripción de la cuenta borrada';
end
$$;

select 'OK: push_subscriptions_by_account.sql' as resultado;
rollback;
