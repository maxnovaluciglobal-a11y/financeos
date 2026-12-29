-- Una escritura directa de la app no puede quitarle a la cuenta un Pro vigente.
--
-- Qué pasaba: la app guarda «Starter» en user_entitlements con un upsert que
-- deja license_key en null. Si la cuenta ya tenía una licencia activa (prueba
-- recién empezada en la pantalla de planes, o Pro pagado al entrar con conexión
-- lenta en la app de tienda), la credencial se perdía; con la prueba, además,
-- fnos_end_pro_trial la daba por terminada.
--
-- Qué hace: si quien escribe es la app (rol authenticated) y la licencia guardada
-- sigue activa, se conservan plan y license_key. Protege también a las versiones
-- ya instaladas. No cambia:
--   * «Desactivar licencia», que borra la fila (DELETE);
--   * cambiar una licencia por otra válida (lo decide lock_entitlements_plan_column);
--   * el vencimiento de la prueba, las compras y el resto de funciones SECURITY
--     DEFINER y service_role (current_user no es authenticated);
--   * pasar a Starter con la licencia vencida o revocada.
--
-- Revertir: drop trigger trg_a_keep_active_pro on public.user_entitlements;
--           drop function public.keep_active_pro_credential();
--           drop function public.fnos_own_pro_is_active();

-- ¿La licencia guardada en la cuenta de esta sesión sigue activa? Sin parámetros:
-- solo responde sobre la propia cuenta.
create or replace function public.fnos_own_pro_is_active()
returns boolean
language sql
volatile
security definer
set search_path to 'public', 'extensions'
as $$
  select exists (
    select 1
      from public.user_entitlements e
      join public.licenses l on l.key_hash = public.fnos_license_key_id(e.license_key)
     where e.user_id = auth.uid()
       and e.license_key is not null
       and l.status = 'active'
       and (l.expires_at is null or l.expires_at > now())
  )
$$;
revoke all on function public.fnos_own_pro_is_active() from public, anon, authenticated, service_role;
grant execute on function public.fnos_own_pro_is_active() to authenticated;

-- SECURITY INVOKER a propósito: con definer, current_user sería siempre el dueño.
create or replace function public.keep_active_pro_credential()
returns trigger
language plpgsql
security invoker
set search_path to 'public', 'extensions'
as $$
begin
  if current_user = 'authenticated'
     and old.license_key is not null
     and (new.license_key is null or new.plan is distinct from 'pro')
     and public.fnos_own_pro_is_active() then
    new.plan := old.plan;
    new.license_key := old.license_key;
  end if;
  return new;
end;
$$;
revoke all on function public.keep_active_pro_credential() from public, anon, authenticated, service_role;

-- «trg_a_»: los triggers BEFORE corren por orden alfabético; este va primero para
-- que los de hash y validación vean la fila definitiva.
drop trigger if exists trg_a_keep_active_pro on public.user_entitlements;
create trigger trg_a_keep_active_pro
  before update on public.user_entitlements
  for each row execute function public.keep_active_pro_credential();
