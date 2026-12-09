-- Large changes stage privately and commit under the same row lock as ordinary saves.
alter table hq_sync.workspace
  add column records_batch_id uuid,
  add column records_batch_next_index integer not null default 0;

create table hq_sync.workspace_record_batch (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  record_key text not null,
  sequence bigint not null,
  expected_version bigint not null,
  value jsonb,
  bytes integer not null,
  primary key (workspace_id, record_key)
);

create table hq_sync.workspace_record_batch_receipt (
  workspace_id uuid not null references hq_sync.workspace(id) on delete cascade,
  operation_id uuid not null,
  batch_index integer not null,
  request_hash bytea not null,
  result jsonb not null,
  primary key (workspace_id, operation_id, batch_index)
);

revoke all on hq_sync.workspace_record_batch, hq_sync.workspace_record_batch_receipt
  from public, anon, authenticated, service_role;
alter table hq_sync.workspace_record_batch enable row level security;
alter table hq_sync.workspace_record_batch_receipt enable row level security;

create function public.save_hq_workspace_record_batch(
  p_workspace_id uuid, p_operation_id uuid, p_batch_index integer, p_final boolean, p_changes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := hq_sync.require_account_owner();
  current_workspace hq_sync.workspace%rowtype;
  receipt hq_sync.workspace_record_batch_receipt%rowtype;
  payload_hash bytea;
  staged_count bigint;
  staged_bytes bigint;
  incoming_bytes bigint;
  stamps jsonb;
  outcome jsonb;
begin
  select * into current_workspace from hq_sync.workspace
  where id = p_workspace_id and owner_id = account_id
  for update;
  if not found then
    raise insufficient_privilege using message = 'HQ workspace access denied';
  end if;
  if not current_workspace.records_active or p_operation_id is null or p_final is null
    or p_batch_index is null or p_batch_index not between 0 and 1023 then
    raise invalid_parameter_value using message = 'Invalid staged HQ record save';
  end if;

  perform hq_sync.validate_record_batch(p_changes, false);
  payload_hash := pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(
    p_final, p_changes
  )::text, 'UTF8'));

  select * into receipt from hq_sync.workspace_record_batch_receipt
  where workspace_id = p_workspace_id and operation_id = p_operation_id and batch_index = p_batch_index;
  if found then
    if receipt.request_hash <> payload_hash then
      raise invalid_parameter_value using message = 'HQ operation ID already used';
    end if;
    if receipt.result ->> 'status' <> 'pending' or current_workspace.records_batch_id = p_operation_id then
      return receipt.result;
    end if;
    return '{"status":"conflict"}'::jsonb;
  end if;

  if p_batch_index = 0 and current_workspace.records_batch_id is distinct from p_operation_id then
    delete from hq_sync.workspace_record_batch where workspace_id = p_workspace_id;
  elsif current_workspace.records_batch_id is distinct from p_operation_id
     or current_workspace.records_batch_next_index <> p_batch_index then
    return '{"status":"conflict"}'::jsonb;
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_changes) as input(item)
    join hq_sync.workspace_record_batch as staged
      on staged.workspace_id = p_workspace_id and staged.record_key = item ->> 'key'
  ) then
    return '{"status":"conflict"}'::jsonb;
  end if;

  select count(*), coalesce(sum(bytes::bigint), 0) into staged_count, staged_bytes
  from hq_sync.workspace_record_batch where workspace_id = p_workspace_id;
  select sum(pg_catalog.octet_length(item::text) + 2) into incoming_bytes
  from pg_catalog.jsonb_array_elements(p_changes) as input(item);
  staged_count := staged_count + pg_catalog.jsonb_array_length(p_changes);
  if staged_count > 8192 or staged_bytes + incoming_bytes > 20000000 then
    raise invalid_parameter_value using message = 'Staged HQ record save exceeds its size limit';
  end if;

  insert into hq_sync.workspace_record_batch (
    workspace_id, record_key, sequence, expected_version, value, bytes
  )
  select p_workspace_id, item ->> 'key', p_batch_index::bigint * 128 + ordinal,
    (item ->> 'expectedVersion')::bigint, nullif(item -> 'value', 'null'::jsonb),
    pg_catalog.octet_length(item::text) + 2
  from pg_catalog.jsonb_array_elements(p_changes) with ordinality as input(item, ordinal);

  if not p_final then
    outcome := '{"status":"pending"}'::jsonb;
  elsif exists (
    select 1 from hq_sync.workspace_record_batch as staged
    left join hq_sync.workspace_record as stored
      on stored.workspace_id = staged.workspace_id and stored.record_key = staged.record_key
    where staged.workspace_id = p_workspace_id
      and staged.expected_version <> coalesce(stored.version, 0)
  ) then
    outcome := '{"status":"conflict"}'::jsonb;
  else
    with written as (
      insert into hq_sync.workspace_record (workspace_id, record_key, version, value)
      select p_workspace_id, record_key, current_workspace.records_cursor
        + row_number() over (order by sequence), value
      from hq_sync.workspace_record_batch
      where workspace_id = p_workspace_id
      on conflict (workspace_id, record_key) do update
        set version = excluded.version, value = excluded.value
      returning record_key, version
    )
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('key', record_key, 'version', version) order by version
    ) into stamps from written;
    update hq_sync.workspace set records_cursor = current_workspace.records_cursor + staged_count
    where id = p_workspace_id;
    outcome := pg_catalog.jsonb_build_object('status', 'saved', 'stamps', stamps);
  end if;

  if p_final then
    delete from hq_sync.workspace_record_batch where workspace_id = p_workspace_id;
  end if;
  update hq_sync.workspace
  set records_batch_id = p_operation_id,
    records_batch_next_index = case when p_final then -1 else p_batch_index + 1 end
  where id = p_workspace_id;

  insert into hq_sync.workspace_record_batch_receipt (
    workspace_id, operation_id, batch_index, request_hash, result
  ) values (p_workspace_id, p_operation_id, p_batch_index, payload_hash, outcome);
  return outcome;
end;
$$;

revoke all on function public.save_hq_workspace_record_batch(uuid, uuid, integer, boolean, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_hq_workspace_record_batch(uuid, uuid, integer, boolean, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
