-- Keep the legacy snapshot as an archive after atomically activating record sync.
alter table hq_sync.workspace
  add column records_cursor bigint not null default 0
    check (records_cursor between 0 and 9007199254740991),
  add column records_active boolean not null default false,
  add column records_import_id uuid,
  add column records_import_revision integer,
  add column records_import_next_batch integer not null default 0;

create table hq_sync.workspace_record (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  record_key text not null check (pg_catalog.octet_length(record_key) between 1 and 160),
  version bigint not null check (version between 1 and 9007199254740991),
  value jsonb check (value is null or pg_catalog.jsonb_typeof(value) = 'object'),
  primary key (workspace_id, record_key),
  unique (workspace_id, version)
);

create table hq_sync.workspace_record_receipt (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  operation_id uuid not null,
  request_hash bytea not null,
  result jsonb not null,
  primary key (workspace_id, operation_id)
);

create table hq_sync.workspace_record_import_receipt (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  operation_id uuid not null,
  batch_index integer not null,
  request_hash bytea not null,
  status text not null check (status in ('pending', 'ready')),
  primary key (workspace_id, operation_id, batch_index)
);

revoke all on hq_sync.workspace_record, hq_sync.workspace_record_receipt,
  hq_sync.workspace_record_import_receipt from public, anon, authenticated, service_role;
alter table hq_sync.workspace_record enable row level security;
alter table hq_sync.workspace_record_receipt enable row level security;
alter table hq_sync.workspace_record_import_receipt enable row level security;

create or replace function public.save_hq_workspace(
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
  account_id uuid := hq_sync.require_account_owner();
  records_active boolean;
begin
  -- Serialize legacy saves and the final import so neither can pass the other.
  select workspace.records_active into records_active
  from hq_sync.workspace as workspace
  where id = p_workspace_id and owner_id = account_id
  for update;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  if records_active then
    raise invalid_parameter_value using message = 'This HQ workspace now uses record sync';
  end if;
  return hq_sync.save_hq_workspace(
    p_workspace_id, p_expected_revision, p_operation_id, p_schema_version, p_snapshot
  );
end;
$$;

create function public.get_hq_workspace_records(p_cursor bigint, p_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := hq_sync.require_account_owner();
  current_workspace hq_sync.workspace%rowtype;
  page_records jsonb;
  page_cursor bigint;
  page_has_more boolean;
begin
  if p_cursor is null or p_cursor not between 0 and 9007199254740991
    or p_limit is null or p_limit not between 1 and 128 then
    raise invalid_parameter_value using message = 'Invalid HQ record page';
  end if;

  -- A share lock keeps the advertised sequence and returned records on the same
  -- committed state while allowing simultaneous readers.
  select * into current_workspace from hq_sync.workspace where owner_id = account_id for share;
  if not found then
    insert into hq_sync.workspace (owner_id) values (account_id) on conflict (owner_id) do nothing;
    select * into strict current_workspace from hq_sync.workspace where owner_id = account_id for share;
  end if;

  if not current_workspace.records_active then
    return pg_catalog.jsonb_build_object(
      'workspaceId', current_workspace.id, 'cursor', p_cursor, 'headCursor', 0, 'hasMore', false,
      'migrationRevision', current_workspace.revision, 'records', '[]'::jsonb
    );
  end if;

  with candidates as materialized (
    select record_key, version, value
    from hq_sync.workspace_record
    where workspace_id = current_workspace.id and version > p_cursor
      and version <= current_workspace.records_cursor
    order by version
    limit p_limit + 1
  ), entries as (
    select version, pg_catalog.jsonb_build_object(
      'key', record_key, 'version', version, 'value', value
    ) as entry
    from candidates
    order by version
    limit p_limit
  ), sized as (
    select *, sum(pg_catalog.octet_length(entry::text) + 2) over (order by version) as total_bytes
    from entries
  )
  select coalesce(pg_catalog.jsonb_agg(entry order by version), '[]'::jsonb),
    coalesce(pg_catalog.max(version), p_cursor),
    (select count(*) from candidates) > count(*)
  into page_records, page_cursor, page_has_more
  from sized where total_bytes <= 5100000;

  return pg_catalog.jsonb_build_object(
    'workspaceId', current_workspace.id, 'cursor', page_cursor,
    'headCursor', current_workspace.records_cursor, 'hasMore', page_has_more,
    'migrationRevision', null, 'records', page_records
  );
end;
$$;

-- Keep shape validation before any writes or casts. JSON null means a retained tombstone.
create function hq_sync.validate_record_batch(p_batch jsonb, p_is_import boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  batch_length integer;
begin
  if pg_catalog.jsonb_typeof(p_batch) is distinct from 'array'
    or pg_catalog.octet_length(p_batch::text) > 5000000 then
    raise invalid_parameter_value using message = 'Invalid HQ record batch';
  end if;
  batch_length := pg_catalog.jsonb_array_length(p_batch);
  if batch_length > 128 or (batch_length = 0 and not p_is_import) then
    raise invalid_parameter_value using message = 'Invalid HQ record batch size';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_batch) as input(item)
    where pg_catalog.jsonb_typeof(item -> 'key') is distinct from 'string'
      or pg_catalog.octet_length(item ->> 'key') not between 1 and 160
      or coalesce(pg_catalog.jsonb_typeof(item -> 'value'), '') not in ('object', 'null')
      or (p_is_import and pg_catalog.jsonb_typeof(item -> 'value') <> 'object')
      or (not p_is_import and (
        pg_catalog.jsonb_typeof(item -> 'expectedVersion') is distinct from 'number'
        or (item ->> 'expectedVersion') !~ '^(0|[1-9][0-9]{0,15})$'
        or (
          pg_catalog.char_length(item ->> 'expectedVersion') = 16
          and (item ->> 'expectedVersion') collate "C" > '9007199254740991'
        )
      ))
  ) or (
    select count(distinct item ->> 'key') <> batch_length
    from pg_catalog.jsonb_array_elements(p_batch) as input(item)
  ) then
    raise invalid_parameter_value using message = 'Invalid HQ record batch';
  end if;
end;
$$;

create function public.save_hq_workspace_records(
  p_workspace_id uuid, p_operation_id uuid, p_changes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := hq_sync.require_account_owner();
  current_workspace hq_sync.workspace%rowtype;
  receipt hq_sync.workspace_record_receipt%rowtype;
  payload_hash bytea;
  outcome jsonb;
  result_records jsonb;
  conflict_found boolean;
begin
  select * into current_workspace from hq_sync.workspace
  where id = p_workspace_id and owner_id = account_id
  for update;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  if not current_workspace.records_active or p_operation_id is null then
    raise invalid_parameter_value using message = 'HQ record sync is not ready';
  end if;

  perform hq_sync.validate_record_batch(p_changes, false);
  payload_hash := pg_catalog.sha256(pg_catalog.convert_to(p_changes::text, 'UTF8'));
  select * into receipt from hq_sync.workspace_record_receipt
  where workspace_id = p_workspace_id and operation_id = p_operation_id;
  if found then
    if receipt.request_hash <> payload_hash then
      raise invalid_parameter_value using message = 'HQ operation ID already used';
    end if;
    if receipt.result ->> 'status' = 'conflict' then
      return receipt.result;
    end if;
    -- Rebuild successful receipt values from the hash-verified batch rather than saving
    -- another copy of every historical edit.
    select pg_catalog.jsonb_agg(entry || pg_catalog.jsonb_build_object('value', item -> 'value')
      order by ordinal)
    into result_records
    from pg_catalog.jsonb_array_elements(receipt.result -> 'records') with ordinality as replay(entry, ordinal)
    join pg_catalog.jsonb_array_elements(p_changes) as input(item)
      on entry ->> 'key' = item ->> 'key';
    return pg_catalog.jsonb_build_object('status', 'saved', 'records', result_records);
  end if;

  select exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_changes) as input(item)
    left join hq_sync.workspace_record as stored
      on stored.workspace_id = p_workspace_id and stored.record_key = item ->> 'key'
    where (item ->> 'expectedVersion')::bigint <> coalesce(stored.version, 0)
  ) into conflict_found;

  if conflict_found then
    -- The client can pull the remaining latest records independently. Keep the reply
    -- below the buffered API limit even when it conflicts with several large values.
    with conflicts as (
      select ordinal, pg_catalog.jsonb_build_object(
        'key', item ->> 'key', 'version', coalesce(stored.version, 0), 'value', stored.value
      ) as entry
      from pg_catalog.jsonb_array_elements(p_changes) with ordinality as input(item, ordinal)
      left join hq_sync.workspace_record as stored
        on stored.workspace_id = p_workspace_id and stored.record_key = item ->> 'key'
      where (item ->> 'expectedVersion')::bigint <> coalesce(stored.version, 0)
      order by ordinal
      limit 16
    ), sized as (
      select *, sum(pg_catalog.octet_length(entry::text) + 2) over (order by ordinal) as total_bytes
      from conflicts
    )
    select pg_catalog.jsonb_agg(entry order by ordinal) into result_records
    from sized where total_bytes <= 5100000;

    outcome := pg_catalog.jsonb_build_object('status', 'conflict', 'records', result_records);
    insert into hq_sync.workspace_record_receipt (workspace_id, operation_id, request_hash, result)
    values (p_workspace_id, p_operation_id, payload_hash, outcome);
    return outcome;
  end if;

  with written as (
    insert into hq_sync.workspace_record (workspace_id, record_key, version, value)
    select p_workspace_id, item ->> 'key', current_workspace.records_cursor + ordinal,
      nullif(item -> 'value', 'null'::jsonb)
    from pg_catalog.jsonb_array_elements(p_changes) with ordinality as input(item, ordinal)
    on conflict (workspace_id, record_key) do update
      set version = excluded.version, value = excluded.value
    returning record_key, version, value
  )
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'key', record_key, 'version', version, 'value', value
  ) order by version)
  into result_records
  from written;

  update hq_sync.workspace
  set records_cursor = current_workspace.records_cursor + pg_catalog.jsonb_array_length(p_changes)
  where id = p_workspace_id;

  insert into hq_sync.workspace_record_receipt (workspace_id, operation_id, request_hash, result)
  select p_workspace_id, p_operation_id, payload_hash, pg_catalog.jsonb_build_object(
    'status', 'saved', 'records', pg_catalog.jsonb_agg(item - 'value' order by ordinal)
  )
  from pg_catalog.jsonb_array_elements(result_records) with ordinality as response(item, ordinal);

  return pg_catalog.jsonb_build_object('status', 'saved', 'records', result_records);
end;
$$;

create function public.import_hq_workspace_records(
  p_workspace_id uuid,
  p_legacy_revision integer,
  p_operation_id uuid,
  p_batch_index integer,
  p_final boolean,
  p_records jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := hq_sync.require_account_owner();
  current_workspace hq_sync.workspace%rowtype;
  receipt hq_sync.workspace_record_import_receipt%rowtype;
  payload_hash bytea;
  first_batch boolean;
  starting_cursor bigint;
  outcome text;
begin
  select * into current_workspace from hq_sync.workspace
  where id = p_workspace_id and owner_id = account_id
  for update;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  if p_legacy_revision is null or p_legacy_revision < 0 or p_operation_id is null
    or p_batch_index is null or p_batch_index not between 0 and 2147483646 or p_final is null then
    raise invalid_parameter_value using message = 'Invalid HQ record import parameters';
  end if;

  perform hq_sync.validate_record_batch(p_records, true);
  payload_hash := pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(
    p_legacy_revision, p_final, p_records
  )::text, 'UTF8'));

  if p_legacy_revision <> current_workspace.revision then
    return '{"status":"conflict"}'::jsonb;
  end if;

  select * into receipt from hq_sync.workspace_record_import_receipt
  where workspace_id = p_workspace_id and operation_id = p_operation_id and batch_index = p_batch_index;
  if found then
    if receipt.request_hash <> payload_hash then
      raise invalid_parameter_value using message = 'HQ operation ID already used';
    end if;
    if current_workspace.records_import_id = p_operation_id then
      return pg_catalog.jsonb_build_object('status', receipt.status);
    end if;
    return '{"status":"conflict"}'::jsonb;
  end if;

  if current_workspace.records_active then
    return '{"status":"conflict"}'::jsonb;
  end if;

  first_batch := p_batch_index = 0 and current_workspace.records_import_id is distinct from p_operation_id;
  if first_batch then
    -- Reinitialization only touches data that has never been visible to any reader.
    delete from hq_sync.workspace_record where workspace_id = p_workspace_id;
    starting_cursor := 0;
  elsif current_workspace.records_import_id = p_operation_id
    and current_workspace.records_import_revision = p_legacy_revision
    and current_workspace.records_import_next_batch = p_batch_index then
    if exists (
      select 1 from pg_catalog.jsonb_array_elements(p_records) as input(item)
      join hq_sync.workspace_record as staged
        on staged.workspace_id = p_workspace_id and staged.record_key = item ->> 'key'
    ) then
      return '{"status":"conflict"}'::jsonb;
    end if;
    starting_cursor := current_workspace.records_cursor;
  else
    return '{"status":"conflict"}'::jsonb;
  end if;

  insert into hq_sync.workspace_record (workspace_id, record_key, version, value)
  select p_workspace_id, item ->> 'key', starting_cursor + ordinal, item -> 'value'
  from pg_catalog.jsonb_array_elements(p_records) with ordinality as input(item, ordinal);

  update hq_sync.workspace set
    records_cursor = starting_cursor + pg_catalog.jsonb_array_length(p_records),
    records_active = p_final,
    records_import_id = p_operation_id,
    records_import_revision = p_legacy_revision,
    records_import_next_batch = p_batch_index + 1
  where id = p_workspace_id;

  outcome := case when p_final then 'ready' else 'pending' end;
  insert into hq_sync.workspace_record_import_receipt (
    workspace_id, operation_id, batch_index, request_hash, status
  ) values (p_workspace_id, p_operation_id, p_batch_index, payload_hash, outcome);
  return pg_catalog.jsonb_build_object('status', outcome);
end;
$$;

revoke all on function hq_sync.validate_record_batch(jsonb, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.get_hq_workspace_records(bigint, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.save_hq_workspace_records(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.import_hq_workspace_records(uuid, integer, uuid, integer, boolean, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.get_hq_workspace_records(bigint, integer) to authenticated;
grant execute on function public.save_hq_workspace_records(uuid, uuid, jsonb) to authenticated;
grant execute on function public.import_hq_workspace_records(uuid, integer, uuid, integer, boolean, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
