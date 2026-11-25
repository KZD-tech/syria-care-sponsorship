-- Proof of payment (bank transfer slip, CDM receipt): one private file, optionally shared by several payments.
-- Staff upload and see everything; a sponsor sees only the proofs of their own payments. Files are never public.

alter table public.payments add column if not exists proof_path text;

alter table public.payments drop constraint if exists payments_proof_path_format;
alter table public.payments add constraint payments_proof_path_format
  check (proof_path is null or proof_path ~ '^proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$');

-- The sponsor policy below looks proofs up by path.
create index if not exists payments_proof_path_idx on public.payments (proof_path) where proof_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5 * 1024 * 1024, array['image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists payment_proofs_read on storage.objects;
drop policy if exists payment_proofs_insert on storage.objects;
drop policy if exists payment_proofs_delete on storage.objects;

create policy payment_proofs_read on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      (select public.staff_role()) is not null
      or exists (
        select 1 from public.payments p
        where p.proof_path = storage.objects.name
          and p.sponsor_id in (select s.id from public.sponsors s where s.user_id = (select auth.uid()))
      )
    )
  );

create policy payment_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (select public.staff_role()) in ('admin', 'staff'));

-- No update policy: a stored proof is never overwritten. Admins can delete; staff can only remove their own upload
-- that no payment uses yet (cleanup after a failed save).
create policy payment_proofs_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      (select public.staff_role()) = 'admin'
      or (
        (select public.staff_role()) = 'staff'
        and owner_id = (select auth.uid())::text
        and not exists (select 1 from public.payments p where p.proof_path = storage.objects.name)
      )
    )
  );
