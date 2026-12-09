const jpegPrefix = 'data:image/jpeg;base64,';
type MediaPath = (string | number)[];

interface MediaReference {
  slot: number;
  path: MediaPath;
  hash: string;
  padding: number;
}

interface WireRecord {
  kind: string;
  fields?: string[][];
  value?: string;
  mediaRefs?: MediaReference[];
}

interface MediaTransport {
  putMedia(hash: string, dataUrl: string): Promise<void>;
  getMedia(hash: string): Promise<Uint8Array>;
}

function previewBytes(data: string) {
  if (!data.startsWith(jpegPrefix) || data.length > 2_500_000) return;
  try {
    const bytes = Uint8Array.from(atob(data.slice(jpegPrefix.length)), (character) =>
      character.charCodeAt(0),
    );
    if (
      bytes.length >= 4 &&
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes.at(-2) === 255 &&
      bytes.at(-1) === 217
    )
      return bytes;
  } catch {
    // A legacy snapshot can contain an unusable preview. Preserve its exact backup value.
  }
}

async function hashOf(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function imageDataUrl(bytes: Uint8Array, padding: number) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return jpegPrefix + btoa(binary).replace(/=+$/, '') + '='.repeat(padding);
}

function inlineSlots(record: WireRecord) {
  if (record.kind === 'value' && typeof record.value === 'string') return [0];
  if (record.kind !== 'object' || !Array.isArray(record.fields)) return [];
  return record.fields.flatMap((entry, index) => (entry.length === 2 ? [index] : []));
}

function readText(record: WireRecord, slot: number) {
  return record.kind === 'value' && slot === 0 ? record.value : record.fields?.[slot]?.[1];
}

function writeText(record: WireRecord, slot: number, value: unknown) {
  const text = JSON.stringify(value);
  if (record.kind === 'value' && slot === 0) record.value = text;
  else record.fields![slot][1] = text;
}

export function workspaceRecordMedia(transport: MediaTransport) {
  const bytesByHash = new Map<string, Uint8Array>();
  const uploaded = new Set<string>();

  async function pack(value: object) {
    const record = structuredClone(value) as WireRecord;
    const references: MediaReference[] = [];
    for (const slot of inlineSlots(record)) {
      const text = readText(record, slot)!;
      // Skip parsing the common case of text fields and non-media records.
      if (!text.includes(jpegPrefix)) continue;
      async function collect(input: unknown, path: MediaPath): Promise<unknown> {
        if (typeof input === 'string') {
          const bytes = previewBytes(input);
          if (!bytes) return input;
          const hash = await hashOf(bytes);
          if (!uploaded.has(hash)) {
            await transport.putMedia(hash, input);
            uploaded.add(hash);
          }
          bytesByHash.set(hash, bytes);
          references.push({ slot, path, hash, padding: input.match(/=+$/)?.[0].length ?? 0 });
          return null;
        }
        if (!input || typeof input !== 'object') return input;
        if (Array.isArray(input)) {
          for (const [index, child] of input.entries())
            input[index] = await collect(child, [...path, index]);
        } else {
          for (const [key, child] of Object.entries(input)) {
            Object.defineProperty(input, key, {
              value: await collect(child, [...path, key]),
              enumerable: true,
              configurable: true,
              writable: true,
            });
          }
        }
        return input;
      }
      writeText(record, slot, await collect(JSON.parse(text), []));
    }
    if (references.length) record.mediaRefs = references;
    return record;
  }

  async function unpack(value: object) {
    if (!Object.hasOwn(value, 'mediaRefs')) return value;
    const record = structuredClone(value) as WireRecord;
    if (!Array.isArray(record.mediaRefs)) throw new Error('HQ received invalid media references.');
    const slots = new Map<number, unknown>();
    for (const entry of record.mediaRefs) {
      if (
        !entry ||
        !Number.isInteger(entry.slot) ||
        entry.slot < 0 ||
        !/^[a-f0-9]{64}$/.test(entry.hash) ||
        ![0, 1, 2].includes(entry.padding) ||
        !Array.isArray(entry.path) ||
        entry.path.some((part) => typeof part !== 'string' && (!Number.isInteger(part) || part < 0))
      )
        throw new Error('HQ received an invalid media reference.');
      if (!slots.has(entry.slot)) {
        const text = readText(record, entry.slot);
        if (typeof text !== 'string') throw new Error('HQ could not locate an image field.');
        slots.set(entry.slot, JSON.parse(text));
      }
      let bytes = bytesByHash.get(entry.hash);
      if (!bytes) {
        bytes = await transport.getMedia(entry.hash);
        if ((await hashOf(bytes)) !== entry.hash) throw new Error('HQ received a damaged image.');
        bytesByHash.set(entry.hash, bytes);
        uploaded.add(entry.hash);
      }
      const image = imageDataUrl(bytes, entry.padding);
      const root = slots.get(entry.slot);
      if (!entry.path.length) {
        if (root !== null) throw new Error('HQ received a duplicate image reference.');
        slots.set(entry.slot, image);
        continue;
      }
      let parent = root;
      for (const key of entry.path.slice(0, -1)) {
        if (!parent || typeof parent !== 'object' || !Object.hasOwn(parent, key))
          throw new Error('HQ received a missing image path.');
        parent = Reflect.get(parent, key);
      }
      const key = entry.path.at(-1)!;
      if (
        !parent ||
        typeof parent !== 'object' ||
        !Object.hasOwn(parent, key) ||
        Reflect.get(parent, key) !== null
      )
        throw new Error('HQ received an invalid image path.');
      Reflect.set(parent, key, image);
    }
    for (const [slot, data] of slots) writeText(record, slot, data);
    delete record.mediaRefs;
    return record;
  }

  return { pack, unpack };
}
