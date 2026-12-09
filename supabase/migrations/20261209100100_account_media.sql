-- Account media is content-addressed and can only be inserted/read by its owner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hq-account-media', 'hq-account-media', false, 2500000, array['image/jpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy hq_account_media_read on storage.objects
for select to authenticated
using (
  bucket_id = 'hq-account-media'
  and (select auth.uid()) is not null
  and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  and pg_catalog.char_length(name) = 105
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}[.]jpg$')
);

create policy hq_account_media_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'hq-account-media'
  and (select auth.uid()) is not null
  and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  and pg_catalog.char_length(name) = 105
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}[.]jpg$')
);
