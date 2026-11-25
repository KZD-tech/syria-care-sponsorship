-- Why and when a sponsorship ended. Stored on the 'ended' row of sponsorship_history:
--   end_reason     one of a fixed list
--   effective_date the day the sponsor stopped (may differ from the day it was recorded)
--   original_end   the contract end date before the sponsorship was stopped (orphans.sponsorship_end is cleared)
alter table public.sponsorship_history
  add column if not exists end_reason text,
  add column if not exists effective_date date,
  add column if not exists original_end date;

alter table public.sponsorship_history drop constraint if exists sponsorship_history_end_reason_check;
alter table public.sponsorship_history add constraint sponsorship_history_end_reason_check
  check (end_reason is null or end_reason in ('sponsor_stopped', 'contract_ended', 'not_eligible', 'moved', 'transferred', 'other'));

-- NOT VALID: existing rows are not re-checked; every new or changed row is.
alter table public.sponsorship_history drop constraint if exists sponsorship_history_end_details_only_when_ended;
alter table public.sponsorship_history add constraint sponsorship_history_end_details_only_when_ended
  check (action = 'ended' or (end_reason is null and effective_date is null and original_end is null)) not valid;
