-- Prueba de Pro sin tarjeta: 30 días en vez de 14 (decisión 5 del 18-dic-2026,
-- benchmark de mercado: «Cómo cancelar» a un toque y aviso 3 días antes).
--
-- Redefine public.start_pro_trial() copiada tal cual de
-- 20261126000000_reverse_trial.sql (sección 3), con un solo cambio en el cuerpo:
--   v_end := now() + interval '30 days'   (antes '14 days')
-- y el texto del COMMENT ON FUNCTION (14 → 30). Mismos revoke/grant (la fila de
-- supabase/tests/acl-esperada.json no cambia: la función ya existía).
--
-- Solo afecta a las pruebas que empiecen después de aplicarla: las que ya están
-- en curso conservan su ends_at (pro_trials y licenses no se tocan).
-- La app ya usa 30 (src/config.js pricing.trialDays, src/core/proTrial.js
-- TRIAL_DAYS); hasta aplicar esto, el servidor sigue emitiendo 14 y la app
-- muestra la fecha real que devuelve la RPC (ends_at).
--
-- NO cambia pro_trial_emails_due(): el correo 'day10' sigue saliendo el día 10
-- desde el inicio (con 30 días quedarían ~20). Su texto usa los días que quedan
-- de verdad, pero el momento conviene moverlo en una migración aparte.
--
-- Aplicar (Walter):
--   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas --workdir "$(mktemp -d)" -f "$PWD/supabase/migrations/20261218120000_pro_trial_30_days.sql"
--   supabase migration repair --status applied 20261218120000 --linked --project-ref nelwgbcddwiaimzbcuas
-- Antes, comparar con producción:
--   select pg_get_functiondef('public.start_pro_trial()'::regprocedure);

create or replace function public.start_pro_trial()
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_t      public.pro_trials%rowtype;
  v_key    text;
  v_client text;
  v_id     text;
  v_n      int;
  v_start  timestamptz := now();
  v_end    timestamptz := now() + interval '30 days';
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;
  -- S1: una sesión anónima nunca empieza la prueba (en producción están apagadas;
  -- esto es la segunda barrera).
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'not_eligible');
  end if;
  -- Dos toques seguidos (o dos dispositivos) no crean dos pruebas.
  perform pg_advisory_xact_lock(hashtext('pro_trial:' || v_uid::text));
  -- S5: la fila de la cuenta queda bloqueada hasta el final, así una compra que
  -- llega a la vez (attach_license_to_account) espera y no la pisamos.
  perform 1 from public.user_entitlements where user_id = v_uid for update;

  select * into v_t from public.pro_trials where user_id = v_uid;
  if found then
    if v_t.ended_at is null and v_t.converted_at is null and v_t.ends_at > now() then
      select e.license_key into v_key from public.user_entitlements e
       where e.user_id = v_uid and e.license_key is not null
         and public.fnos_license_id(e.license_key) = v_t.key_hash;
      if v_key is not null then
        return jsonb_build_object('ok', true, 'already', true, 'license_key', v_key,
          'started_at', public.fnos_epoch_ms(v_t.started_at), 'ends_at', public.fnos_epoch_ms(v_t.ends_at));
      end if;
    end if;
    return jsonb_build_object('ok', false, 'error', 'already_used');
  end if;

  if not public.fnos_pro_trial_eligible(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_eligible');
  end if;

  select lower(btrim(u.email)) into v_email from auth.users u where u.id = v_uid;
  v_client := encode(extensions.gen_random_bytes(32), 'hex');
  v_id := public.fnos_license_id(v_client);
  if v_id is null then
    -- Sin la pimienta de Vault no hay licencias: mejor no emitir nada.
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  begin
    -- S2: la licencia nace sin correo y el correo se pone recién con la fila de
    -- pro_trials creada. Así el trigger del CRM (que mira licenses por correo)
    -- ya sabe que es una prueba y no marca al contacto como pago (ni corta la
    -- secuencia de Starter, ni lo deja 'perdido' después).
    insert into public.licenses (key_hash, key_hash_v, plan, status, email, expires_at, is_trial, trial_ends_at)
    values (v_id, 2, 'pro', 'active', null, v_end, true, v_end);
    insert into public.pro_trials (user_id, key_hash, started_at, ends_at)
    values (v_uid, v_id, v_start, v_end);
    update public.licenses set email = v_email where key_hash = v_id;
    -- Pasa por los triggers de user_entitlements (una licencia, una cuenta; plan
    -- 'pro' solo con licencia activa) con el rol de la sesión. S5: solo si la
    -- cuenta sigue sin licencia; si no, se deshace todo el bloque.
    insert into public.user_entitlements (user_id, plan, license_key, updated_at)
    values (v_uid, 'pro', v_client, now())
    on conflict (user_id) do update
      set plan = 'pro', license_key = excluded.license_key, updated_at = now()
      where public.user_entitlements.license_key is null;
    get diagnostics v_n = row_count;
    if v_n = 0 then
      raise exception 'pro_trial_not_eligible' using errcode = 'PT001';
    end if;
    perform public.fnos_trial_tombstone(v_email);
  exception when sqlstate 'PT001' then
    return jsonb_build_object('ok', false, 'error', 'not_eligible');
  end;

  return jsonb_build_object('ok', true, 'license_key', v_client,
    'started_at', public.fnos_epoch_ms(v_start), 'ends_at', public.fnos_epoch_ms(v_end));
end;
$function$;
comment on function public.start_pro_trial() is
  'Reverse trial: empieza los 30 días de Pro sin tarjeta para la cuenta de la sesión (correo confirmado, no anónima). Idempotente mientras la prueba está en curso.';
revoke all on function public.start_pro_trial() from public, anon, authenticated;
grant execute on function public.start_pro_trial() to authenticated, service_role;
