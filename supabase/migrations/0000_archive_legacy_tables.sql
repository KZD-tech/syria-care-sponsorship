-- Run BEFORE 0001 when the project already has the legacy tables from supabase-schema.sql.
-- If public.orphans / public.sponsors exist WITHOUT the new columns (orphans.code_no,
-- sponsors.name_key), they are renamed to *_legacy so 0001 can create the real tables.
-- Nothing is deleted: rows, foreign keys and policies stay with the renamed tables.
-- Safe to re-run: it does nothing once the new schema is in place.
do $$
begin
  if to_regclass('public.orphans') is not null
     and not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'orphans' and column_name = 'code_no') then
    alter table public.orphans rename to orphans_legacy;
  end if;

  if to_regclass('public.sponsors') is not null
     and not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'sponsors' and column_name = 'name_key') then
    alter table public.sponsors rename to sponsors_legacy;
  end if;
end $$;
