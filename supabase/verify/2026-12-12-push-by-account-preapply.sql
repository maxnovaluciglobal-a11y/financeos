-- Antes de aplicar 20261212140000_push_subscriptions_by_account.sql en producción.
-- Solo lectura. Cada fila debe decir ok = true; si alguna dice false, NO aplicar
-- y revisar (producción no está como la deja el repo).
--   supabase db query --linked --project-ref nelwgbcddwiaimzbcuas --workdir "$(mktemp -d)" \
--     -f "$PWD/supabase/verify/2026-12-12-push-by-account-preapply.sql"
select 'push_subscriptions sin user_id todavía' as chequeo,
       not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'push_subscriptions' and column_name = 'user_id') as ok
union all
select 'key_hash todavía NOT NULL',
       (select is_nullable = 'NO' from information_schema.columns
         where table_schema = 'public' and table_name = 'push_subscriptions' and column_name = 'key_hash')
union all
select 'fail_count existe (20261123000100 aplicada)',
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'push_subscriptions' and column_name = 'fail_count')
union all
-- La versión de 20261126000000 (exige vencimiento). Si producción tiene otra, la migración la pisaría.
select 'save_push_subscription es la de 20261126000000',
       (select pg_get_functiondef('public.save_push_subscription(text,text,text,text)'::regprocedure)
                 like '%expires_at is null or expires_at > now()%'
           and pg_get_functiondef('public.save_push_subscription(text,text,text,text)'::regprocedure)
                 like '%push_endpoint_allowed(p_endpoint)%'
           and pg_get_functiondef('public.save_push_subscription(text,text,text,text)'::regprocedure)
                 not like '%user_id%')
union all
select 'las funciones nuevas no existen',
       to_regprocedure('public.save_account_push_subscription(text,text,text)') is null
   and to_regprocedure('public.push_targets_for_license(text)') is null
union all
select 'pro_trials y user_entitlements existen',
       to_regclass('public.pro_trials') is not null and to_regclass('public.user_entitlements') is not null;
