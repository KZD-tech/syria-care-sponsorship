-- Compact payment ledger for the app's initial load (~190 kB instead of ~2.9 MB of rows).
-- One element per child+sponsor: [orphan_id, sponsor_id, default_method, cells], each cell
--   [month_index (year*12+month-1), amount, kind]                       kind 0 = unpaid/cancelled, 1 = imported masterlist cell
--   [month_index, amount, 2, id, payment_date, method, reference]       kind 2 = payment recorded in the app
-- Imported cells whose method differs from the group default carry it as a 4th element.
-- SECURITY INVOKER: the caller's Row Level Security applies, so sponsors still only receive their own payments.
create or replace function public.payment_ledger()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with rows as (
    select p.*, (p.payment_date is null and p.legacy_reference like 'ORPHANAID%') as imported
    from public.payments p
    where p.orphan_id is not null
  ), defaults as (
    select orphan_id, sponsor_id, mode() within group (order by payment_method) filter (where imported) as default_method
    from rows group by orphan_id, sponsor_id
  ), grouped as (
    select r.orphan_id, r.sponsor_id, d.default_method,
      jsonb_agg(
        case
          when r.status = 'cancelled' then jsonb_build_array(r.year * 12 + r.month - 1, 0, 0)
          when r.imported and r.payment_method is not distinct from d.default_method then jsonb_build_array(r.year * 12 + r.month - 1, r.amount, 1)
          when r.imported then jsonb_build_array(r.year * 12 + r.month - 1, r.amount, 1, r.payment_method)
          else jsonb_build_array(r.year * 12 + r.month - 1, r.amount, 2, r.id, r.payment_date, r.payment_method, r.reference_number)
        end order by r.year, r.month) as cells
    from rows r join defaults d on d.orphan_id = r.orphan_id and d.sponsor_id = r.sponsor_id
    group by r.orphan_id, r.sponsor_id, d.default_method
  )
  select coalesce(jsonb_agg(jsonb_build_array(orphan_id, sponsor_id, default_method, cells)), '[]'::jsonb) from grouped
$$;
revoke execute on function public.payment_ledger() from public, anon;
grant execute on function public.payment_ledger() to authenticated;
