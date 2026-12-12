-- Prueba de track_event, product_milestones, app_activity_days, nps_claim con
-- puntaje y las métricas nuevas del informe semanal (20261212120000).
-- SOLO en la base local del job `db` (scripts/test-db). Se revierte entera.
-- (auth.uid() de la imagen de prueba lee request.jwt.claim.sub; producción,
-- request.jwt.claims: se fijan los dos.)
begin;
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  r jsonb; n int; ok boolean; wk date;
begin
  insert into auth.users (id, email, instance_id, aud, role, created_at) values
    (a,'ana-events@t.local','00000000-0000-0000-0000-000000000000','authenticated','authenticated', now()),
    (b,'beto-events@t.local','00000000-0000-0000-0000-000000000000','authenticated','authenticated', now());

  -- Sin sesión no escribe nada.
  set local role authenticated;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  r := public.track_event('active');
  assert r->>'error' = 'no_session', 'sin sesión: ' || r::text;

  -- A abre la app dos veces el mismo día, carga su primer movimiento y entra a Inversiones.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  r := public.track_event('active');
  assert (r->>'ok')::boolean, 'active: ' || r::text;
  r := public.track_event('active');
  assert (r->>'ok')::boolean, 'active repetido no falla';
  r := public.track_event('first_tx');
  assert (r->>'ok')::boolean, 'first_tx';
  r := public.track_event('first_tx');
  assert (r->>'ok')::boolean, 'first_tx repetido no falla';
  r := public.track_event('invest_active');
  assert (r->>'ok')::boolean, 'invest_active';
  r := public.track_event('borrar_todo');
  assert r->>'error' = 'bad_event', 'evento desconocido: ' || r::text;

  -- La cuenta no puede leer ni escribir las tablas directo.
  ok := false;
  begin
    perform 1 from public.product_milestones;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'authenticated no lee product_milestones';
  ok := false;
  begin
    insert into public.app_activity_days (user_id) values (b);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'authenticated no escribe app_activity_days';

  reset role;
  select count(*) into n from public.app_activity_days where user_id = a;
  assert n = 1, 'un día por cuenta: ' || n;
  select count(*) into n from public.product_milestones where user_id = a;
  assert n = 1, 'un hito: ' || n;
  select count(*) into n from public.invest_activity_days where user_id = a;
  assert n = 1, 'Inversiones de la app cuenta para Invest: ' || n;

  -- NPS con puntaje; uno solo por cuenta; fuera de rango rechazado.
  r := public.nps_claim(a, 9);
  assert (r->>'ok')::boolean, 'nps 9: ' || r::text;
  r := public.nps_claim(a, 3);
  assert r->>'error' = 'already_answered', 'segundo nps: ' || r::text;
  r := public.nps_claim(b, 11);
  assert r->>'error' = 'bad_args', 'nps 11: ' || r::text;
  r := public.nps_claim(b);
  assert (r->>'ok')::boolean, 'nps sin puntaje (versión vieja de send-feedback): ' || r::text;
  select score into n from public.nps_answers where user_id = a;
  assert n = 9, 'puntaje guardado: ' || n;

  -- Métricas de la semana actual (las cuentas .local no son internas).
  wk := (now() at time zone 'utc')::date - (extract(isodow from (now() at time zone 'utc'))::int - 1);
  r := public.funnel_report_metrics(wk);
  assert (r->>'usaron')::int >= 1, 'usaron: ' || r::text;
  assert (r->>'primer_movimiento')::int >= 1, 'primer_movimiento: ' || r::text;
  assert (r->>'inversiones')::int >= 1, 'inversiones: ' || r::text;
  assert (r->>'nps_respuestas')::int >= 1, 'nps_respuestas: ' || r::text;

  -- La purga borra solo lo de más de 400 días.
  insert into public.app_activity_days (user_id, day) values (b, current_date - 500);
  n := public.purge_old_activity_days();
  assert n = 1, 'purga: ' || n;

  -- Borrar la cuenta se lleva sus filas.
  delete from auth.users where id = a;
  select count(*) into n from public.product_milestones where user_id = a;
  assert n = 0, 'cascade hitos';
  select count(*) into n from public.app_activity_days where user_id = a;
  assert n = 0, 'cascade días';
end $$;
rollback;
