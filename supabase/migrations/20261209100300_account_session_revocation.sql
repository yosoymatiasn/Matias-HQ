-- Supabase can still accept the signature of an unexpired JWT after GoTrue removes
-- its session. Account data requires that the session still belong to the caller.
create function hq_sync.account_session_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions as session
    where session.user_id = auth.uid()
      and session.id = case
        when (auth.jwt() ->> 'session_id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
          then (auth.jwt() ->> 'session_id')::uuid
        else null
      end
  );
$$;
revoke all on function hq_sync.account_session_is_active()
  from public, anon, authenticated, service_role;
-- Storage policies may invoke the predicate, while the private schema remains unexposed.
grant execute on function hq_sync.account_session_is_active() to authenticated;

create or replace function hq_sync.require_account_owner()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  account_id uuid;
begin
  select id into account_id from auth.users where id = auth.uid() and is_anonymous is false;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  if not hq_sync.account_session_is_active() then
    raise sqlstate 'PT401' using message = 'HQ account session revoked';
  end if;
  return account_id;
end;
$$;

-- The gateway also checks the live session before media reads, since a hosted CDN
-- may answer a Storage request without reaching its origin policies.
create function public.check_hq_account_session()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform hq_sync.require_account_owner();
end;
$$;
revoke all on function public.check_hq_account_session()
  from public, anon, authenticated, service_role;
grant execute on function public.check_hq_account_session() to authenticated;

alter policy hq_account_media_read on storage.objects
using (
  bucket_id = 'hq-account-media'
  and (select hq_sync.account_session_is_active())
  and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  and pg_catalog.char_length(name) = 105
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}[.]jpg$')
);

alter policy hq_account_media_insert on storage.objects
with check (
  bucket_id = 'hq-account-media'
  and (select hq_sync.account_session_is_active())
  and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  and pg_catalog.char_length(name) = 105
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}[.]jpg$')
);

notify pgrst, 'reload schema';
