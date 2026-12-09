export class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function revision(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2_147_483_647
  );
}

export async function readLimitedBytes(
  source: Request | Response,
  limit: number,
  error: RequestError,
) {
  if (Number(source.headers.get('content-length')) > limit) {
    await source.body?.cancel().catch(() => {});
    throw error;
  }
  const reader = source.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel().catch(() => {});
      throw error;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, length);
}

export function upstreamFailure(status: number) {
  if (status === 401) return new RequestError(401, 'Sign in to open your workspace.');
  if (status === 403) return new RequestError(403, 'This account cannot open the workspace.');
  if (status === 413) return new RequestError(413, 'This workspace is too large to sync.');
  if (status === 429) return new RequestError(429, 'Too many attempts. Try again shortly.');
  if (status === 400 || status === 422)
    return new RequestError(400, 'HQ could not accept that workspace request.');
  return new RequestError(502, 'HQ could not reach its account service.');
}
