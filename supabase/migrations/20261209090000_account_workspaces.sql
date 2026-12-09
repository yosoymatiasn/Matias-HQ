-- Keep existing workspace IDs, snapshots, and receipts while enforcing one workspace per owner.
alter table hq_sync.workspace drop column singleton;
alter table hq_sync.workspace add primary key (owner_id);

-- Keep the original read and save implementations private. The public wrappers below
-- require a real account before calling either legacy RPC or the account-onboarding RPC.
alter function public.get_hq_workspace(integer) set schema hq_sync;
alter function public.save_hq_workspace(uuid, integer, uuid, integer, text) set schema hq_sync;
revoke all on function hq_sync.get_hq_workspace(integer)
  from public, anon, authenticated, service_role;
revoke all on function hq_sync.save_hq_workspace(uuid, integer, uuid, integer, text)
  from public, anon, authenticated, service_role;

create function hq_sync.require_account_owner()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  account_id uuid;
begin
  -- Supabase anonymous accounts can also carry the authenticated role.
  select id into account_id from auth.users where id = auth.uid() and is_anonymous is false;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  return account_id;
end;
$$;
revoke all on function hq_sync.require_account_owner()
  from public, anon, authenticated, service_role;

create function public.get_hq_workspace(p_known_revision integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform hq_sync.require_account_owner();
  return hq_sync.get_hq_workspace(p_known_revision);
end;
$$;

create function public.save_hq_workspace(
  p_workspace_id uuid,
  p_expected_revision integer,
  p_operation_id uuid,
  p_schema_version integer,
  p_snapshot text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform hq_sync.require_account_owner();
  return hq_sync.save_hq_workspace(
    p_workspace_id, p_expected_revision, p_operation_id, p_schema_version, p_snapshot
  );
end;
$$;

create function public.get_or_create_hq_account_workspace()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := hq_sync.require_account_owner();
begin
  -- A concurrent first login may create the same owner's row. Read it in a
  -- separate statement so it is visible once the conflicting insert commits.
  insert into hq_sync.workspace (owner_id) values (account_id)
  on conflict (owner_id) do nothing;
  return hq_sync.get_hq_workspace(null);
end;
$$;

revoke all on function public.get_hq_workspace(integer)
  from public, anon, authenticated, service_role;
revoke all on function public.save_hq_workspace(uuid, integer, uuid, integer, text)
  from public, anon, authenticated, service_role;
revoke all on function public.get_or_create_hq_account_workspace()
  from public, anon, authenticated, service_role;
grant execute on function public.get_hq_workspace(integer) to authenticated;
grant execute on function public.save_hq_workspace(uuid, integer, uuid, integer, text) to authenticated;
grant execute on function public.get_or_create_hq_account_workspace() to authenticated;

-- Make the new RPC visible to an already-running PostgREST once this migration commits.
notify pgrst, 'reload schema';
