import { createHash } from 'node:crypto';
import { maxHqPreviewChars } from '../../src/persistence/media-validation.ts';
import {
  isRecord,
  readLimitedBytes,
  RequestError,
  upstreamFailure,
} from './workspace-account-request.ts';

const bucket = 'hq-account-media';
const jpegPrefix = 'data:image/jpeg;base64,';
const previewBytesLimit = Math.floor(((maxHqPreviewChars - jpegPrefix.length) * 3) / 4);

type AccountMedia =
  { kind: 'get'; hash: string } | { kind: 'put'; hash: string; bytes: Uint8Array<ArrayBuffer> };

function jpegMatches(bytes: Uint8Array, hash: string) {
  return (
    bytes.length > 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9 &&
    createHash('sha256').update(bytes).digest('hex') === hash
  );
}

export function accountMediaAction(body: Record<string, unknown>): AccountMedia | undefined {
  if (body.action !== 'media-get' && body.action !== 'media-put') return;
  if (typeof body.hash !== 'string' || !/^[a-f0-9]{64}$/.test(body.hash))
    throw new RequestError(400, 'Invalid workspace media ID.');
  if (body.action === 'media-get') return { kind: 'get', hash: body.hash };

  const data = body.dataUrl;
  if (typeof data !== 'string' || !data.toLowerCase().startsWith(jpegPrefix))
    throw new RequestError(400, 'HQ can sync JPEG previews.');
  if (data.length > maxHqPreviewChars)
    throw new RequestError(413, 'This preview is too large to sync.');
  const encoded = data.slice(jpegPrefix.length);
  const decoded = Buffer.from(encoded, 'base64');
  const canonical = decoded.toString('base64');
  if (
    (encoded !== canonical && encoded !== canonical.replace(/=+$/, '')) ||
    !jpegMatches(decoded, body.hash)
  )
    throw new RequestError(400, 'This JPEG preview is invalid.');
  return { kind: 'put', hash: body.hash, bytes: decoded };
}

type StorageRequest = (path: string, request: RequestInit) => Promise<Response>;

async function storageErrorStatus(response: Response) {
  // Older Storage deployments wrap an underlying 4xx status in an HTTP 400 response.
  if (response.status === 400) {
    try {
      const bytes = await readLimitedBytes(
        response,
        4096,
        new RequestError(502, 'Invalid storage error.'),
      );
      const value: unknown = JSON.parse(bytes.toString('utf8'));
      const status = isRecord(value) ? Number(value.statusCode) : NaN;
      if ([401, 403, 404, 409, 413, 429].includes(status)) return status;
    } catch {
      // The gateway can still return a generic error from the original HTTP status.
    }
  } else {
    await response.body?.cancel().catch(() => {});
  }
  return response.status;
}

export async function transferAccountMedia(
  media: AccountMedia,
  ownerId: string,
  request: StorageRequest,
) {
  const storagePath = '/' + bucket + '/' + ownerId + '/' + media.hash + '.jpg';
  const invalid = new RequestError(502, 'HQ received an invalid stored preview.');

  async function load() {
    const response = await request('/storage/v1/object/authenticated' + storagePath, {
      method: 'GET',
    });
    if (!response.ok) {
      const status = await storageErrorStatus(response);
      if (status === 404) return;
      throw upstreamFailure(status);
    }
    const bytes = await readLimitedBytes(response, previewBytesLimit, invalid);
    if (!jpegMatches(bytes, media.hash)) throw invalid;
    return bytes;
  }

  if (media.kind === 'get') {
    const bytes = await load();
    if (!bytes) throw new RequestError(404, 'That workspace preview was not found.');
    return { kind: 'get', bytes } as const;
  }

  const response = await request('/storage/v1/object' + storagePath, {
    method: 'POST',
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'no-store, max-age=0',
      'x-upsert': 'false',
    },
    body: media.bytes,
  });
  if (response.ok) await response.body?.cancel().catch(() => {});
  else {
    // Storage versions report immutable duplicates as either 400 or 409.
    const status = await storageErrorStatus(response);
    if ((status !== 400 && status !== 409) || !(await load())) throw upstreamFailure(status);
  }
  return { kind: 'put', hash: media.hash } as const;
}
