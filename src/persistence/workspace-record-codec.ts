type RecordMap = Map<string, object>;
type RecordPath = readonly string[];

type FieldShape = { kind: 'object' | 'list' | 'days'; shape: ObjectShape } | { kind: 'board' };
type ObjectShape = Readonly<Record<string, FieldShape>>;

// Inline values and names are JSON strings so Postgres JSONB cannot reorder nested fields
// or reject legacy escape sequences (such as NUL or a lone surrogate).
type Field = readonly [name: string] | readonly [name: string, value: string];

const rootKey = 'workspace';
const recordKeyLimit = 160;
const utf8 = new TextEncoder();
const emptyShape: ObjectShape = {};
const object = (shape: ObjectShape): FieldShape => ({ kind: 'object', shape });
const keyed = (shape = emptyShape): FieldShape => ({ kind: 'list', shape });
const days = (shape = emptyShape): FieldShape => ({ kind: 'days', shape });

const card: ObjectShape = { items: keyed() };
const board: ObjectShape = { cards: keyed(card) };
const person: ObjectShape = { cards: keyed(card), reminders: keyed() };
const area: ObjectShape = {
  cards: keyed(card),
  links: keyed(),
  people: keyed(person),
  routine: keyed(),
  tabs: keyed(),
  tasks: keyed(),
};
const historyDay: ObjectShape = {
  highlights: keyed(),
  plan: object({ priorities: keyed() }),
  routines: keyed(),
  tasks: keyed(),
};
const workspace: ObjectShape = {
  areaGroups: keyed(),
  areas: keyed(area),
  completions: days(),
  dashboard: object(board),
  daily: object(board),
  dailyInputs: keyed(),
  dayHistory: days(historyDay),
  dev: object({ notes: keyed() }),
  focus: object(emptyShape),
  media: keyed(),
  nyc: keyed(),
  nycArchive: keyed(),
  nycCategories: keyed(),
  pinboard: { kind: 'board' },
  preferences: object(emptyShape),
  priorities: keyed(),
  profile: object(board),
  shortcuts: keyed(),
  tasks: keyed(),
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordKey(path: RecordPath): string {
  return path.length ? JSON.stringify(path) : rootKey;
}

function usablePath(path: RecordPath): boolean {
  return utf8.encode(recordKey(path)).byteLength <= recordKeyLimit;
}

function writeObject(
  data: Record<string, unknown>,
  path: RecordPath,
  shape: ObjectShape,
  records: RecordMap,
) {
  const fields: Field[] = [];
  records.set(recordKey(path), { kind: 'object', fields });
  for (const [name, value] of Object.entries(data)) {
    const childPath = [...path, name];
    const branch = Object.hasOwn(shape, name) ? shape[name] : undefined;
    const split = branch && usablePath(childPath) && writeField(value, childPath, branch, records);
    fields.push(split ? [JSON.stringify(name)] : [JSON.stringify(name), JSON.stringify(value)]);
  }
}

function writeField(
  value: unknown,
  path: RecordPath,
  branch: FieldShape,
  records: RecordMap,
): boolean {
  if (Array.isArray(value) && (branch.kind === 'list' || branch.kind === 'board')) {
    const items: [string, Record<string, unknown>][] = [];
    const seen = new Set<string>();
    for (const item of value) {
      if (
        !isObject(item) ||
        typeof item.id !== 'string' ||
        seen.has(item.id) ||
        !usablePath([...path, item.id])
      )
        return false;
      seen.add(item.id);
      items.push([item.id, item]);
    }
    records.set(recordKey(path), { kind: 'list', ids: items.map(([id]) => JSON.stringify(id)) });
    for (const [id, item] of items)
      writeObject(item, [...path, id], branch.kind === 'list' ? branch.shape : emptyShape, records);
    return true;
  }
  if (!isObject(value)) return false;
  if (branch.kind === 'object' || branch.kind === 'board') {
    writeObject(value, path, branch.kind === 'object' ? branch.shape : board, records);
    return true;
  }
  if (branch.kind !== 'days') return false;

  const fields: Field[] = [];
  records.set(recordKey(path), { kind: 'object', fields });
  for (const [date, entry] of Object.entries(value)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && usablePath([...path, date])) {
      fields.push([JSON.stringify(date)]);
      if (isObject(entry)) writeObject(entry, [...path, date], branch.shape, records);
      else records.set(recordKey([...path, date]), { kind: 'value', value: JSON.stringify(entry) });
    } else fields.push([JSON.stringify(date), JSON.stringify(entry)]);
  }
  return true;
}

/** Keep original order in manifests so item edits need only replace the item record. */
export function encodeWorkspaceRecords(snapshot: string): Map<string, object> {
  const data: unknown = JSON.parse(snapshot);
  if (!isObject(data)) throw new Error('The workspace snapshot must be a JSON object.');
  const records: RecordMap = new Map();
  writeObject(data, [], workspace, records);
  return records;
}

function invalidRecords(): never {
  throw new Error('The workspace records are incomplete or invalid.');
}

function readJson(value: unknown): unknown {
  if (typeof value !== 'string') return invalidRecords();
  try {
    return JSON.parse(value);
  } catch {
    return invalidRecords();
  }
}

function readUniqueName(value: unknown, seen: Set<string>): string {
  const name = readJson(value);
  if (typeof name !== 'string' || seen.has(name)) return invalidRecords();
  seen.add(name);
  return name;
}

function readRecord(path: RecordPath, records: ReadonlyMap<string, object>): unknown {
  const record = records.get(recordKey(path));
  if (!isObject(record) || !usablePath(path)) return invalidRecords();
  const seen = new Set<string>();
  if (record.kind === 'object' && Array.isArray(record.fields)) {
    return Object.fromEntries(
      record.fields.map((field: unknown) => {
        if (!Array.isArray(field) || (field.length !== 1 && field.length !== 2))
          return invalidRecords();
        const name = readUniqueName(field[0], seen);
        return [
          name,
          field.length === 2 ? readJson(field[1]) : readRecord([...path, name], records),
        ];
      }),
    );
  }
  if (record.kind === 'list' && Array.isArray(record.ids)) {
    return record.ids.map((entry: unknown) => {
      const id = readUniqueName(entry, seen);
      const item = readRecord([...path, id], records);
      if (!isObject(item) || item.id !== id) return invalidRecords();
      return item;
    });
  }
  if (record.kind === 'value') return readJson(record.value);
  return invalidRecords();
}

export function decodeWorkspaceRecords(records: ReadonlyMap<string, object>): string {
  // Only records reachable from the root are visible. Deleted collections may leave
  // independent descendants behind until their tombstones are collected.
  const data = readRecord([], records);
  if (!isObject(data)) return invalidRecords();
  return JSON.stringify(data);
}
