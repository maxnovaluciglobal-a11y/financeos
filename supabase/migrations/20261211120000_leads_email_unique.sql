-- DAT-11: one row per email in each lead table, enforced by the database.
--
-- Until now uniqueness relied only on the register_*_lead functions (advisory
-- lock + lookup by lower(email) before insert). They stay as they are; these
-- constraints are the backstop if a future writer skips them.
--   * unique index on lower(email) replaces the plain lower(email) index
--     (same expression, so the lookups in register_*_lead keep their index);
--   * CHECK that the stored email is already lowercase and trimmed, which is
--     what every register_*_lead function writes.
-- newsletter_signups already has unique (lower(email), product) since
-- 20261019210000, so it is not touched here.
-- Verified on production before applying (11-dic-2026): 0 duplicates and
-- 0 non-normalized emails in the five tables.

begin;

do $$
declare t text;
begin
  foreach t in array array['starter_leads', 'demo_leads', 'diagnostico_leads',
                           'tax_calculator_leads', 'invest_leads'] loop
    execute format('create unique index if not exists %I on public.%I (lower(email))',
                   t || '_email_lower_key', t);
    execute format('drop index if exists public.%I', t || '_email_lower_idx');
    if not exists (select 1 from pg_constraint
                    where conrelid = format('public.%I', t)::regclass
                      and conname = t || '_email_normalized_check') then
      execute format('alter table public.%I add constraint %I check (email = lower(btrim(email)))',
                     t, t || '_email_normalized_check');
    end if;
  end loop;
end $$;

commit;
