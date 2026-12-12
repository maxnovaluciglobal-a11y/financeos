-- Prueba de lifecycle_emails_due / claim / release / baja (20261212130000).
-- SOLO en la base local del job `db` (scripts/test-db). Se revierte entera.
begin;
do $$
declare
  nuevo uuid := gen_random_uuid(); activo uuid := gen_random_uuid(); viejo uuid := gen_random_uuid();
  sin_conf uuid := gen_random_uuid(); interno uuid := gen_random_uuid(); ido uuid := gen_random_uuid();
  t timestamptz := timestamptz '2026-12-20 15:00:00+00';
  n int; id1 uuid; id2 uuid; r jsonb;
begin
  insert into auth.users (id, email, instance_id, aud, role, created_at, email_confirmed_at) values
    (nuevo,   'nuevo-lc@t.local',   '00000000-0000-0000-0000-000000000000','authenticated','authenticated', t - interval '2 days',  t),
    (activo,  'activo-lc@t.local',  '00000000-0000-0000-0000-000000000000','authenticated','authenticated', t - interval '2 days',  t),
    (viejo,   'viejo-lc@t.local',   '00000000-0000-0000-0000-000000000000','authenticated','authenticated', timestamptz '2026-11-01', t),
    (sin_conf,'sinconf-lc@t.local', '00000000-0000-0000-0000-000000000000','authenticated','authenticated', t - interval '2 days',  null),
    (interno, 'maxnovaluciglobal+lc@gmail.com','00000000-0000-0000-0000-000000000000','authenticated','authenticated', t - interval '2 days', t),
    (ido,     'ido-lc@t.local',     '00000000-0000-0000-0000-000000000000','authenticated','authenticated', timestamptz '2026-12-12 10:00:00+00', t);
  insert into public.product_milestones (user_id, event) values (activo, 'first_tx'), (ido, 'first_tx');
  -- "ido" usó la app por última vez hace 15 días.
  insert into public.app_activity_days (user_id, day) values (ido, (t at time zone 'utc')::date - 15);

  select count(*) into n from public.lifecycle_emails_due(t) d where d.user_id = nuevo and d.step = 'activation_1';
  assert n = 1, 'cuenta nueva sin movimiento: activation_1';
  select count(*) into n from public.lifecycle_emails_due(t) d where d.user_id in (activo, viejo, sin_conf, interno);
  assert n = 0, 'con movimiento, anterior al 12-dic, sin confirmar o interna: nada (' || n || ')';
  select count(*) into n from public.lifecycle_emails_due(t) d where d.user_id = ido and d.step = 'comeback_14';
  assert n = 1, 'sin abrir hace 15 días: comeback_14';
  select count(*) into n from public.lifecycle_emails_due(t + interval '4 days 12 hours') d where d.user_id = nuevo;
  assert n = 0, 'entre los días 6 y 7 no manda nada';
  select count(*) into n from public.lifecycle_emails_due(t + interval '2 days') d where d.user_id = nuevo and d.step = 'activation_3';
  assert n = 1, 'día 4: activation_3';

  -- Reclamar una sola vez; soltar permite reintentar.
  id1 := public.lifecycle_email_claim(nuevo, 'activation_1');
  assert id1 is not null, 'claim';
  id2 := public.lifecycle_email_claim(nuevo, 'activation_1');
  assert id2 is null, 'segundo claim';
  select count(*) into n from public.lifecycle_emails_due(t) d where d.user_id = nuevo and d.step = 'activation_1';
  assert n = 0, 'ya enviado no vuelve';
  perform public.lifecycle_email_release(nuevo, 'activation_1');
  select count(*) into n from public.lifecycle_emails_due(t) d where d.user_id = nuevo;
  assert n = 1, 'soltado vuelve a estar pendiente';

  -- Baja con el id del correo (anon): corta todos los pasos.
  id1 := public.lifecycle_email_claim(nuevo, 'activation_1');
  set local role anon;
  r := public.unsubscribe_lifecycle_email(id1);
  assert (r->>'ok')::boolean, 'baja: ' || r::text;
  r := public.unsubscribe_lifecycle_email(gen_random_uuid());
  assert not (r->>'ok')::boolean, 'id desconocido';
  reset role;
  select count(*) into n from public.lifecycle_emails_due(t + interval '2 days') d where d.user_id = nuevo;
  assert n = 0, 'con baja no recibe activation_3';

  -- anon no ve la lista de pendientes.
  set local role anon;
  begin
    perform 1 from public.lifecycle_emails_due(t);
    assert false, 'anon no debería poder';
  exception when insufficient_privilege then null;
  end;
  reset role;

  delete from auth.users where id = nuevo;
  select count(*) into n from public.lifecycle_emails where user_id = nuevo;
  assert n = 0, 'cascade envíos';
  select count(*) into n from public.lifecycle_email_optout where user_id = nuevo;
  assert n = 0, 'cascade baja';
end $$;
rollback;
