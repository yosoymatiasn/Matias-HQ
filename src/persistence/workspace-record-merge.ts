type RecordValue = object | null;
type Field = [string] | [string, string];

export function equivalent(left: RecordValue | undefined, right: RecordValue | undefined) {
  const normalize = (value: RecordValue | undefined) =>
    JSON.stringify(value ?? null, (_key, data) =>
      data && typeof data === 'object' && !Array.isArray(data)
        ? Object.fromEntries(
            Object.keys(data)
              .sort()
              .map((key) => [key, data[key]]),
          )
        : data,
    );
  return left === right || normalize(left) === normalize(right);
}

function fields(value: RecordValue) {
  if (value === null) return new Map<string, Field>();
  if (!('kind' in value) || value.kind !== 'object' || !('fields' in value)) return;
  if (
    !Array.isArray(value.fields) ||
    !value.fields.every(
      (field: unknown): field is Field =>
        Array.isArray(field) &&
        (field.length === 1 || field.length === 2) &&
        field.every((entry) => typeof entry === 'string'),
    )
  )
    return;
  return new Map(value.fields.map((field) => [field[0], field]));
}

function ids(value: RecordValue) {
  if (value === null) return [];
  if (
    'kind' in value &&
    value.kind === 'list' &&
    'ids' in value &&
    Array.isArray(value.ids) &&
    value.ids.every((id: unknown): id is string => typeof id === 'string')
  )
    return value.ids;
}

export function rebaseRecordValue(
  before: RecordValue | undefined,
  local: RecordValue,
  remote: RecordValue,
  beforeRejected?: RecordValue,
): RecordValue | undefined {
  if (equivalent(local, remote)) return remote;
  if (before === undefined) return;
  if (equivalent(before, remote)) return local;
  if (equivalent(before, local)) return remote;
  if (!local || !remote) return;

  const originalIds = ids(before);
  const localIds = ids(local);
  const remoteIds = ids(remote);
  if (originalIds && localIds && remoteIds) {
    const isAppend = (list: string[]) =>
      list.length >= originalIds.length && originalIds.every((id, index) => list[index] === id);
    // Do not guess a new order when either side removed or moved an existing item.
    if (isAppend(localIds) && isAppend(remoteIds))
      return { kind: 'list', ids: [...new Set([...remoteIds, ...localIds])] };
    return;
  }

  const original = fields(before);
  const draft = fields(local);
  const latest = fields(remote);
  if (!original || !draft || !latest) return;
  const rejectedBase = beforeRejected === undefined ? undefined : fields(beforeRejected);
  const merged = new Map(latest);
  for (const name of new Set([...original.keys(), ...draft.keys()])) {
    const old = original.get(name);
    const changed = draft.get(name);
    const current = latest.get(name);
    if (equivalent(old, changed) || equivalent(changed, current)) continue;
    if (
      !equivalent(old, current) &&
      (!rejectedBase || !equivalent(rejectedBase.get(name), current))
    )
      return;
    if (changed) merged.set(name, changed);
    else merged.delete(name);
  }
  return { kind: 'object', fields: [...merged.values()] };
}

export function changedNoteText(
  previous: RecordValue | undefined,
  value: RecordValue,
  field: string,
) {
  if (!previous) return;
  const old = fields(previous);
  const next = fields(value);
  const name = JSON.stringify(field);
  const text = next?.get(name)?.[1];
  if (!old || !next || text === undefined || equivalent(old.get(name), next.get(name))) return;
  if (
    [...new Set([...old.keys(), ...next.keys()])].some(
      (key) => key !== name && !equivalent(old.get(key), next.get(key)),
    )
  )
    return;
  const decoded: unknown = JSON.parse(text);
  if (typeof decoded === 'string') return decoded;
}

export function noteText(value: RecordValue, field: string) {
  if (!value) return;
  const record = fields(value);
  if (!record) return;
  const entry = record.get(JSON.stringify(field));
  if (!entry) return '';
  const text: unknown = entry[1] === undefined ? undefined : JSON.parse(entry[1]);
  if (typeof text === 'string') return text;
}

export function withNoteText(value: RecordValue, field: string, text: string) {
  const current = fields(value);
  if (!value || !current) return;
  const name = JSON.stringify(field);
  current.set(name, [name, JSON.stringify(text)]);
  return { kind: 'object', fields: [...current.values()] };
}
