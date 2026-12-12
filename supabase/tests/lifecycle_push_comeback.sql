-- Aviso push de regreso (migraciones 20261212150000 y 20261212160000, día 17): lifecycle_pushes_due,
-- claim / release, baja de los correos, cuentas internas, dispositivos por
-- cuenta y por licencia, ACL y borrado en cascada.
-- SOLO en la base local del job `db` (scripts/test-db). Se revierte entera.
begin;

do $$
declare
  t timestamptz := timestamptz '2026-12-30 16:00:00+00';
  d date := (timestamptz '2026-12-30 16:00:00+00' at time zone 'utc')::date;
  ido uuid := gen_random_uuid();      -- Starter, suscripción por cuenta, 17 días sin abrir
  pro uuid := gen_random_uuid();      -- Pro, suscripción vieja solo por licencia, 20 días
  reciente uuid := gen_random_uuid(); -- abrió hace 16 días (le toca el correo, todavía no el push)
  lejano uuid := gen_random_uuid();   -- abrió hace 21 días
  sin_tx uuid := gen_random_uuid();   -- nunca cargó un movimiento
  sin_push uuid := gen_random_uuid(); -- sin suscripción
  baja uuid := gen_random_uuid();     -- se dio de baja de los correos
  interno uuid := gen_random_uuid();  -- cuenta de la empresa
  hp text := encode(digest('FNOS-LC-PUSH-PRO1', 'sha256'), 'hex');
  k text := repeat('B', 87); au text := repeat('a', 22);
  u uuid; n int; id1 uuid; eps text;
begin
  insert into auth.users (id, email, instance_id, aud, role, raw_user_meta_data) values
    (ido,      'ido-lp@t.local',      '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{"lang":"pt"}'),
    (pro,      'pro-lp@t.local',      '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (reciente, 'reciente-lp@t.local', '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (lejano,   'lejano-lp@t.local',   '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (sin_tx,   'sintx-lp@t.local',    '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (sin_push, 'sinpush-lp@t.local',  '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (baja,     'baja-lp@t.local',     '00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}'),
    (interno,  'maxnovaluciglobal+lp@gmail.com','00000000-0000-0000-0000-000000000000','authenticated','authenticated', '{}');
  insert into public.product_milestones (user_id, event)
  select x, 'first_tx' from unnest(array[ido, pro, reciente, lejano, sin_push, baja, interno]) x;
  insert into public.app_activity_days (user_id, day) values
    (ido, d - 40), (ido, d - 17), (pro, d - 20), (reciente, d - 16), (lejano, d - 21),
    (sin_tx, d - 17), (sin_push, d - 17), (baja, d - 17), (interno, d - 17);
  insert into public.lifecycle_email_optout (user_id) values (baja);

  -- Pro: licencia y suscripción de antes (sin user_id).
  insert into public.licenses (key_hash, plan, status, email) values (public.fnos_license_id(hp), 'pro', 'active', 'pro-lp@t.local');
  insert into public.user_entitlements (user_id, plan, license_key) values (pro, 'pro', hp);
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth)
  values (public.fnos_license_id(hp), null, 'https://fcm.googleapis.com/fcm/send/pro-1', k, au);

  -- Starter: 7 dispositivos por cuenta (sale con 5) y uno fuera de la lista.
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth, created_at)
  select null, ido, 'https://fcm.googleapis.com/fcm/send/ido-' || i, k, au, t - interval '1 day' + i * interval '1 minute'
    from generate_series(1, 7) i;
  insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth, created_at)
  values (null, ido, 'https://attacker.example/ido', k, au, t);

  -- El resto con una suscripción cada uno (menos sin_push).
  foreach u in array array[reciente, lejano, sin_tx, baja, interno] loop
    insert into public.push_subscriptions (key_hash, user_id, endpoint, p256dh, auth)
    values (null, u, 'https://fcm.googleapis.com/fcm/send/' || u::text, k, au);
  end loop;

  -- Quiénes tocan: solo ido (17 días) y pro (20 días).
  select count(distinct x.user_id) into n from public.lifecycle_pushes_due(t) x;
  assert n = 2, format('cuentas que tocan: %s (esperado 2)', n);
  assert not exists (select 1 from public.lifecycle_pushes_due(t) x
                      where x.user_id in (reciente, lejano, sin_tx, sin_push, baja, interno)),
    'tocó una cuenta que no corresponde (16 o 21 días, sin movimiento, sin push, baja o interna)';

  -- ido: 5 dispositivos, los más recientes, sin el de attacker; idioma de la cuenta.
  select count(*), string_agg(replace(x.endpoint, 'https://fcm.googleapis.com/fcm/send/', ''), ',' order by x.endpoint)
    into n, eps from public.lifecycle_pushes_due(t) x where x.user_id = ido;
  assert n = 5 and eps = 'ido-3,ido-4,ido-5,ido-6,ido-7', format('dispositivos de ido: %s', eps);
  assert (select bool_and(x.lang = 'pt' and x.step = 'comeback_14') from public.lifecycle_pushes_due(t) x where x.user_id = ido), 'idioma o paso';

  -- pro: la suscripción vieja por licencia.
  select string_agg(x.endpoint, ',') into eps from public.lifecycle_pushes_due(t) x where x.user_id = pro;
  assert eps = 'https://fcm.googleapis.com/fcm/send/pro-1', format('dispositivo de pro: %s', eps);
  assert (select x.lang from public.lifecycle_pushes_due(t) x where x.user_id = pro limit 1) is null, 'sin idioma: null';

  -- Una vez por cuenta: reclamar, no repetir; soltar vuelve a dejarlo pendiente.
  id1 := public.lifecycle_push_claim(ido, 'comeback_14');
  assert id1 is not null, 'claim';
  assert public.lifecycle_push_claim(ido, 'comeback_14') is null, 'segundo claim';
  assert not exists (select 1 from public.lifecycle_pushes_due(t) x where x.user_id = ido), 'ya enviado no vuelve';
  assert not exists (select 1 from public.lifecycle_pushes_due(t + interval '30 days') x where x.user_id = ido), 'ni más adelante';
  perform public.lifecycle_push_release(ido, 'comeback_14');
  assert exists (select 1 from public.lifecycle_pushes_due(t) x where x.user_id = ido), 'soltado vuelve a estar pendiente';
  begin
    perform public.lifecycle_push_claim(ido, 'otro_paso');
    raise exception 'FALLA: aceptó un paso desconocido';
  exception when check_violation then null;
  end;

  -- Volver a abrir la app lo saca de la ventana.
  insert into public.app_activity_days (user_id, day) values (pro, d - 1);
  assert not exists (select 1 from public.lifecycle_pushes_due(t) x where x.user_id = pro), 'abrió ayer: no toca';

  -- Borrar la cuenta borra su registro.
  perform public.lifecycle_push_claim(ido, 'comeback_14');
  delete from auth.users where id = ido;
  assert not exists (select 1 from public.lifecycle_pushes where user_id = ido), 'quedó el registro de una cuenta borrada';

  -- Cron programado.
  assert exists (select 1 from cron.job where jobname = 'lifecycle-push-daily' and schedule = '7 16 * * *'
                  and command like '%send-lifecycle-push%' and command like '%x-cron-secret%'), 'falta el cron diario';
end
$$;

-- ACL: ni anon ni authenticated.
set local role authenticated;
do $$
begin
  begin
    perform * from public.lifecycle_pushes_due(now());
    raise exception 'FALLA: authenticated ejecutó lifecycle_pushes_due';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.lifecycle_push_claim(gen_random_uuid(), 'comeback_14');
    raise exception 'FALLA: authenticated ejecutó lifecycle_push_claim';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.lifecycle_pushes limit 1;
    raise exception 'FALLA: authenticated leyó lifecycle_pushes';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;
set local role anon;
do $$
begin
  begin
    perform public.lifecycle_push_release(gen_random_uuid(), 'comeback_14');
    raise exception 'FALLA: anon ejecutó lifecycle_push_release';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

select 'OK: lifecycle_push_comeback.sql' as resultado;
rollback;
