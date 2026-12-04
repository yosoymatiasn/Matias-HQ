-- The administrator provisions a single owner row after creating that account in Auth.
-- The browser can call the two RPCs and obtains its identity from auth.uid().
create schema hq_sync;
revoke all on schema hq_sync from public, anon, authenticated, service_role;

create table hq_sync.workspace (
  singleton boolean primary key default true check (singleton),
  id uuid not null unique default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  revision integer not null default 0 check (revision >= 0),
  schema_version integer not null default 1 check (schema_version = 1),
  snapshot json,
  updated_at timestamptz,
  check ((revision = 0) = (snapshot is null)),
  check ((revision = 0) = (updated_at is null))
);

create table hq_sync.save_receipt (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  operation_id uuid not null,
  expected_revision integer not null,
  schema_version integer not null,
  snapshot_hash bytea not null,
  revision integer not null,
  primary key (workspace_id, operation_id)
);

revoke all on hq_sync.workspace, hq_sync.save_receipt from public, anon, authenticated, service_role;
alter table hq_sync.workspace enable row level security;
alter table hq_sync.save_receipt enable row level security;

create function public.get_hq_workspace(p_known_revision integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_workspace hq_sync.workspace%rowtype;
begin
  select * into current_workspace
  from hq_sync.workspace
  where owner_id = auth.uid();

  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;

  return pg_catalog.jsonb_build_object(
    'workspaceId', current_workspace.id,
    'revision', current_workspace.revision,
    'schemaVersion', current_workspace.schema_version,
    'snapshot', case when current_workspace.revision = p_known_revision then null
      else current_workspace.snapshot::text end,
    'updatedAt', current_workspace.updated_at
  );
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
declare
  current_workspace hq_sync.workspace%rowtype;
  original_receipt hq_sync.save_receipt%rowtype;
  parsed_snapshot json;
  snapshot_hash bytea;
  next_revision integer;
begin
  -- The same workspace row serializes revision checks, receipts and writes.
  select * into current_workspace
  from hq_sync.workspace
  where id = p_workspace_id and owner_id = auth.uid()
  for update;

  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;

  if p_expected_revision is null or p_expected_revision < 0 or p_operation_id is null
    or p_schema_version is distinct from current_workspace.schema_version or p_snapshot is null then
    raise invalid_parameter_value using message = 'Invalid HQ save parameters';
  end if;

  if pg_catalog.octet_length(p_snapshot) > 5000000 then
    raise invalid_parameter_value using message = 'HQ snapshot exceeds the 5000000-byte limit';
  end if;

  snapshot_hash := pg_catalog.sha256(pg_catalog.convert_to(p_snapshot, 'UTF8'));
  select * into original_receipt
  from hq_sync.save_receipt
  where workspace_id = p_workspace_id and operation_id = p_operation_id;

  if found then
    if original_receipt.expected_revision <> p_expected_revision
      or original_receipt.schema_version <> p_schema_version
      or original_receipt.snapshot_hash <> snapshot_hash then
      raise invalid_parameter_value using message = 'HQ operation ID already used';
    end if;

    return pg_catalog.jsonb_build_object('status', 'saved', 'revision', original_receipt.revision);
  end if;

  if p_expected_revision <> current_workspace.revision then
    return pg_catalog.jsonb_build_object('status', 'conflict', 'revision', current_workspace.revision);
  end if;

  -- Keep the exact JSON string, including legacy escapes, through the round trip.
  parsed_snapshot := p_snapshot::json;
  if pg_catalog.json_typeof(parsed_snapshot) <> 'object' then
    raise invalid_parameter_value using message = 'HQ snapshot must be a JSON object';
  end if;

  next_revision := current_workspace.revision + 1;
  update hq_sync.workspace
  set revision = next_revision,
      snapshot = parsed_snapshot,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_workspace_id;

  insert into hq_sync.save_receipt (
    workspace_id, operation_id, expected_revision, schema_version, snapshot_hash, revision
  ) values (
    p_workspace_id, p_operation_id, p_expected_revision, p_schema_version, snapshot_hash, next_revision
  );

  return pg_catalog.jsonb_build_object('status', 'saved', 'revision', next_revision);
end;
$$;

revoke all on function public.get_hq_workspace(integer) from public, anon, authenticated, service_role;
revoke all on function public.save_hq_workspace(uuid, integer, uuid, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.get_hq_workspace(integer) to authenticated;
grant execute on function public.save_hq_workspace(uuid, integer, uuid, integer, text) to authenticated;
