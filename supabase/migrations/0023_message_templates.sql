-- Admin-editable wording of the system's WhatsApp messages. The functions read this table with the service role and fall back to the
-- built-in wording (supabase/functions/_shared/messageDefs.ts) for any message without a row. Only the super admin can change rows,
-- and only through message_template_save / message_template_reset, which check the placeholders again.

create table if not exists public.message_templates (
  key text primary key,
  body text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.message_templates enable row level security;
revoke all on public.message_templates from anon, authenticated;
grant select on public.message_templates to authenticated;
create policy message_templates_staff_read on public.message_templates for select to authenticated
  using ((select public.staff_role()) is not null);

-- Keep in step with MESSAGE_DEFS (a test compares them).
create or replace function public.message_template_rules() returns jsonb language sql immutable set search_path = '' as $$
  select '{"payment_reminder":{"vars":["sponsor","bulan","anak","jumlah"],"required":[]},"contract_renewal":{"vars":["sponsor","anak","tarikh"],"required":[]},"autodebit_renewal":{"vars":["sponsor","anak","tarikh"],"required":[]},"consent":{"vars":["sponsor","anak","pautan","ayat_sah"],"required":["pautan"]},"pay_link_bayar":{"vars":["sponsor","pautan"],"required":["pautan"]},"pay_link_daftar":{"vars":["sponsor","pautan"],"required":["pautan"]},"receipt":{"vars":["sponsor","anak","bulan","jumlah","tarikh_ayat","resit"],"required":["resit"]}}'::jsonb
$$;

create or replace function public.message_template_save(p_key text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare rules jsonb; used text[]; t text;
begin
  if (select public.staff_role()) is distinct from 'admin' then raise exception 'Hanya admin utama boleh mengubah mesej.' using errcode = '42501'; end if;
  rules := public.message_template_rules() -> p_key;
  if rules is null then raise exception 'Mesej tidak dikenali.'; end if;
  if length(btrim(coalesce(p_body, ''))) < 10 then raise exception 'Mesej terlalu pendek.'; end if;
  if length(p_body) > 1500 then raise exception 'Mesej terlalu panjang.'; end if;
  select coalesce(array_agg(m[1]), '{}') into used from regexp_matches(p_body, '\{\{([^}]*)\}\}', 'g') as m;
  foreach t in array used loop
    if not ((rules -> 'vars') ? t) then raise exception 'Tempat letak {{%}} tidak dikenali.', t; end if;
  end loop;
  for t in select jsonb_array_elements_text(rules -> 'required') loop
    if not (t = any (used)) then raise exception 'Mesej mesti mengandungi {{%}}.', t; end if;
  end loop;
  insert into public.message_templates (key, body, updated_by, updated_at) values (p_key, p_body, (select public.otp_uid()), now())
    on conflict (key) do update set body = excluded.body, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events (actor, action, table_name, row_id, details) values ((select public.otp_uid()), 'message_template.saved', 'message_templates', p_key, '{}'::jsonb);
end $$;

create or replace function public.message_template_reset(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select public.staff_role()) is distinct from 'admin' then raise exception 'Hanya admin utama boleh mengubah mesej.' using errcode = '42501'; end if;
  delete from public.message_templates where key = p_key;
  insert into public.audit_events (actor, action, table_name, row_id, details) values ((select public.otp_uid()), 'message_template.reset', 'message_templates', p_key, '{}'::jsonb);
end $$;

revoke all on function public.message_template_save(text, text), public.message_template_reset(text), public.message_template_rules() from public, anon;
grant execute on function public.message_template_save(text, text), public.message_template_reset(text) to authenticated;
