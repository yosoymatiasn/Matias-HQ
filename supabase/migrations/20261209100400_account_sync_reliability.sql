-- Bind workspace replacement to a known head and preserve receipts after staged turnover.
alter table hq_sync.workspace add column records_batch_expected_cursor bigint;

drop function public.save_hq_workspace_records(uuid, uuid, jsonb);
drop function public.save_hq_workspace_record_batch(uuid, uuid, integer, boolean, jsonb);

create function public.save_hq_workspace_records(
  p_workspace_id uuid, p_operation_id uuid, p_changes jsonb, p_expected_cursor bigint default null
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

  if p_expected_cursor is not null and p_expected_cursor not between 0 and 9007199254740991 then
    raise invalid_parameter_value using message = 'Invalid HQ restore cursor';
  end if;
  if p_expected_cursor is null or p_changes is distinct from '[]'::jsonb then
    perform hq_sync.validate_record_batch(p_changes, false);
  end if;
  payload_hash := pg_catalog.sha256(pg_catalog.convert_to(case when p_expected_cursor is null
    then p_changes::text else pg_catalog.jsonb_build_array(p_expected_cursor, p_changes)::text
  end, 'UTF8'));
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
    return pg_catalog.jsonb_build_object('status', 'saved', 'records', coalesce(result_records, '[]'::jsonb));
  end if;

  -- A backup replaces the workspace the user saw, including records absent from this delta.
  -- The same row lock serializes the cursor check with single and staged writes.
  if p_expected_cursor is not null and p_expected_cursor <> current_workspace.records_cursor then
    outcome := '{"status":"conflict","records":[]}'::jsonb;
    insert into hq_sync.workspace_record_receipt (workspace_id, operation_id, request_hash, result)
    values (p_workspace_id, p_operation_id, payload_hash, outcome);
    return outcome;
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

    outcome := pg_catalog.jsonb_build_object('status', 'conflict', 'records', coalesce(result_records, '[]'::jsonb));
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
    'status', 'saved', 'records', coalesce(pg_catalog.jsonb_agg(item - 'value' order by ordinal), '[]'::jsonb)
  )
  from pg_catalog.jsonb_array_elements(result_records) with ordinality as response(item, ordinal);

  return pg_catalog.jsonb_build_object('status', 'saved', 'records', coalesce(result_records, '[]'::jsonb));
end;
$$;

create function public.save_hq_workspace_record_batch(
  p_workspace_id uuid, p_operation_id uuid, p_batch_index integer, p_final boolean, p_changes jsonb,
  p_expected_cursor bigint default null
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
    or p_batch_index is null or p_batch_index not between 0 and 1023
    or (p_expected_cursor is not null and p_expected_cursor not between 0 and 9007199254740991) then
    raise invalid_parameter_value using message = 'Invalid staged HQ record save';
  end if;

  perform hq_sync.validate_record_batch(p_changes, false);
  payload_hash := pg_catalog.sha256(pg_catalog.convert_to(case when p_expected_cursor is null
    then pg_catalog.jsonb_build_array(p_final, p_changes)::text
    else pg_catalog.jsonb_build_array(p_final, p_changes, p_expected_cursor)::text
  end, 'UTF8'));

  select * into receipt from hq_sync.workspace_record_batch_receipt
  where workspace_id = p_workspace_id and operation_id = p_operation_id and batch_index = p_batch_index;
  if found then
    if receipt.request_hash <> payload_hash then
      raise invalid_parameter_value using message = 'HQ operation ID already used';
    end if;
    -- A finished operation can replay all its earlier receipts even if another device now
    -- owns the staging area. An interrupted operation that lost staging still conflicts.
    if receipt.result ->> 'status' <> 'pending' or current_workspace.records_batch_id = p_operation_id
      or exists (
        select 1 from hq_sync.workspace_record_batch_receipt
        where workspace_id = p_workspace_id and operation_id = p_operation_id
          and batch_index > p_batch_index and result ->> 'status' <> 'pending'
      ) then
      return receipt.result;
    end if;
    return '{"status":"conflict"}'::jsonb;
  end if;

  if p_batch_index = 0 and current_workspace.records_batch_id is distinct from p_operation_id then
    delete from hq_sync.workspace_record_batch where workspace_id = p_workspace_id;
  elsif current_workspace.records_batch_id is distinct from p_operation_id
     or current_workspace.records_batch_next_index <> p_batch_index then
    return '{"status":"conflict"}'::jsonb;
  elsif current_workspace.records_batch_expected_cursor is distinct from p_expected_cursor then
    raise invalid_parameter_value using message = 'HQ restore cursor changed during a staged save';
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
  elsif (p_expected_cursor is not null and p_expected_cursor <> current_workspace.records_cursor)
    or exists (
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
    records_batch_expected_cursor = p_expected_cursor,
    records_batch_next_index = case when p_final then -1 else p_batch_index + 1 end
  where id = p_workspace_id;

  insert into hq_sync.workspace_record_batch_receipt (
    workspace_id, operation_id, batch_index, request_hash, result
  ) values (p_workspace_id, p_operation_id, p_batch_index, payload_hash, outcome);
  return outcome;
end;
$$;

revoke all on function public.save_hq_workspace_records(uuid, uuid, jsonb, bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.save_hq_workspace_record_batch(uuid, uuid, integer, boolean, jsonb, bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.save_hq_workspace_records(uuid, uuid, jsonb, bigint) to authenticated;
grant execute on function public.save_hq_workspace_record_batch(uuid, uuid, integer, boolean, jsonb, bigint)
  to authenticated;

notify pgrst, 'reload schema';
