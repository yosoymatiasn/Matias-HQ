import {
  isWorkspaceAccountSession,
  workspaceAccountCookies,
  workspaceAccountKey,
  workspaceAccountOrigin,
} from '../lib/workspace-account-cookies.ts';
import type { WorkspaceAccountSession } from '../lib/workspace-account-cookies.ts';
import { accountMediaAction, transferAccountMedia } from '../lib/workspace-account-media.ts';
import { accountRecordAction, accountRecordResult } from '../lib/workspace-account-records.ts';
import {
  isRecord,
  readLimitedBytes,
  RequestError,
  revision,
  upstreamFailure,
  uuid,
} from '../lib/workspace-account-request.ts';

export const config = { path: '/api/workspace-account' };
export const workspaceAccountPath = config.path;

interface WorkspaceAccountConfig {
  supabaseUrl: string;
  publishableKey: string;
  sessionKey: string;
  origin?: string;
}

const bodyLimit = 5_800_000;
const snapshotLimit = 5_000_000;
const shortBodyLimit = 1024;
const checkSessionPath = '/rest/v1/rpc/check_hq_account_session';
const bulkActions = new Set([
  'save',
  'records-save',
  'records-save-batch',
  'records-import',
  'media-put',
]);

function reply(value: object, status = 200, extraHeaders?: Headers) {
  const headers = new Headers(extraHeaders);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return Response.json(value, { status, headers });
}

function emailAddress(value: unknown) {
  const email = typeof value === 'string' ? value.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email))
    throw new RequestError(400, 'Enter an email address.');
  return email;
}

async function readBody(request: Request) {
  const bytes = await readLimitedBytes(
    request,
    bodyLimit,
    new RequestError(413, 'This sync request is too large.'),
  );
  let body: unknown;
  try {
    body = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new RequestError(400, 'Invalid workspace request.');
  }
  if (!isRecord(body) || typeof body.action !== 'string')
    throw new RequestError(400, 'Invalid workspace request.');
  if (!bulkActions.has(body.action) && bytes.length > shortBodyLimit)
    throw new RequestError(413, 'This workspace request is too large.');
  return body;
}

function sessionFrom(value: unknown): WorkspaceAccountSession {
  if (!isRecord(value) || !isRecord(value.user) || value.user.is_anonymous === true) {
    throw new RequestError(401, 'Sign in to open your workspace.');
  }
  const session = {
    userId: value.user.id,
    accessToken: value.access_token,
    refreshToken: value.refresh_token,
    expiresAt:
      typeof value.expires_at === 'number'
        ? value.expires_at
        : typeof value.expires_in === 'number'
          ? Math.floor(Date.now() / 1000) + value.expires_in
          : undefined,
  };
  if (!isWorkspaceAccountSession(session) || !uuid(session.userId))
    throw new RequestError(502, 'HQ received an invalid sign-in response.');
  return session;
}

function workspaceAction(body: Record<string, unknown>): {
  path: string;
  body: object;
  kind: 'read' | 'save';
} {
  switch (body.action) {
    case 'open':
      return { path: '/rest/v1/rpc/get_or_create_hq_account_workspace', body: {}, kind: 'read' };
    case 'read':
      if (body.knownRevision !== undefined && !revision(body.knownRevision))
        throw new RequestError(400, 'Invalid workspace revision.');
      return {
        path: '/rest/v1/rpc/get_hq_workspace',
        body: { p_known_revision: body.knownRevision },
        kind: 'read',
      };
    case 'save': {
      const write = body.write;
      if (
        !isRecord(write) ||
        !uuid(write.workspaceId) ||
        !uuid(write.operationId) ||
        write.schemaVersion !== 1 ||
        !revision(write.expectedRevision) ||
        typeof write.snapshot !== 'string'
      )
        throw new RequestError(400, 'Invalid workspace save.');
      if (Buffer.byteLength(write.snapshot, 'utf8') > snapshotLimit)
        throw new RequestError(413, 'This workspace is too large to sync.');
      return {
        path: '/rest/v1/rpc/save_hq_workspace',
        body: {
          p_workspace_id: write.workspaceId,
          p_schema_version: write.schemaVersion,
          p_expected_revision: write.expectedRevision,
          p_operation_id: write.operationId,
          p_snapshot: write.snapshot,
        },
        kind: 'save',
      };
    }
    default:
      throw new RequestError(400, 'Unknown workspace action.');
  }
}

function workspaceResult(value: unknown, kind: string) {
  if (isRecord(value) && revision(value.revision)) {
    if (kind === 'save' && (value.status === 'saved' || value.status === 'conflict'))
      return { status: value.status, revision: value.revision };
    if (
      kind === 'read' &&
      uuid(value.workspaceId) &&
      Number.isSafeInteger(value.schemaVersion) &&
      (typeof value.snapshot === 'string' || value.snapshot === null) &&
      (typeof value.updatedAt === 'string' || value.updatedAt === null)
    ) {
      const { workspaceId, schemaVersion, revision: resultRevision, snapshot, updatedAt } = value;
      return { workspaceId, schemaVersion, revision: resultRevision, snapshot, updatedAt };
    }
  }
  throw new RequestError(502, 'HQ received an invalid workspace response.');
}

async function sessionRevoked(response: Response) {
  if (response.status !== 401 && response.status !== 403) return false;
  const bytes = await readLimitedBytes(
    response,
    4096,
    new RequestError(502, 'HQ received an invalid authorization response.'),
  );
  try {
    const error: unknown = JSON.parse(bytes.toString('utf8'));
    return (
      isRecord(error) && error.code === 'PT401' && error.message === 'HQ account session revoked'
    );
  } catch {
    return false;
  }
}

export function createWorkspaceAccountHandler(options: WorkspaceAccountConfig, fetcher = fetch) {
  const upstreamOrigin = workspaceAccountOrigin(options.supabaseUrl);
  const publicOrigin = options.origin ? workspaceAccountOrigin(options.origin) : undefined;
  const key = workspaceAccountKey(options.sessionKey);
  if (!options.publishableKey.startsWith('sb_publishable_'))
    throw new Error('Workspace accounts require a Supabase publishable key.');

  function upstream(path: string, request: RequestInit, session?: WorkspaceAccountSession) {
    const headers = new Headers(request.headers);
    headers.set('apikey', options.publishableKey);
    if (session) headers.set('Authorization', 'Bearer ' + session.accessToken);
    return fetcher(new URL(path, upstreamOrigin.origin), {
      ...request,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
  }

  function forward(path: string, body: object, session?: WorkspaceAccountSession) {
    return upstream(
      path,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      session,
    );
  }

  return async (request: Request): Promise<Response> => {
    const outgoing = new Headers();
    try {
      if (new URL(request.url).pathname !== workspaceAccountPath)
        throw new RequestError(404, 'Workspace account endpoint not found.');
      if (request.method !== 'POST') {
        outgoing.set('Allow', 'POST');
        throw new RequestError(405, 'Use a POST request.');
      }
      const requestOrigin = workspaceAccountOrigin(request.url);
      if (!publicOrigin && requestOrigin.protocol === 'https:')
        throw new RequestError(503, 'HQ accounts are unavailable.');
      const origin = publicOrigin ?? requestOrigin;
      if (requestOrigin.origin !== origin.origin || request.headers.get('Origin') !== origin.origin)
        throw new RequestError(403, 'Open HQ directly to sign in.');
      const contentType = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if (contentType !== 'application/json') throw new RequestError(415, 'Use a JSON request.');
      const body = await readBody(request);
      const cookies = workspaceAccountCookies(request, origin, key);

      if (body.action === 'request-code') {
        const response = await forward('/auth/v1/otp', {
          email: emailAddress(body.email),
          create_user: false,
        });
        // An invite status or per-address rate limit must not reveal whether the address exists.
        if (response.status >= 500) throw upstreamFailure(response.status);
        return reply({});
      }
      if (body.action === 'verify-code') {
        const email = emailAddress(body.email);
        if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code))
          throw new RequestError(400, 'Enter the six-digit sign-in code.');
        const response = await forward('/auth/v1/verify', {
          email,
          token: body.code,
          type: 'email',
        });
        if ([400, 401, 403, 404, 422].includes(response.status))
          throw new RequestError(401, 'That code is invalid or has expired.');
        if (!response.ok) throw upstreamFailure(response.status);
        const session = sessionFrom(await response.json());
        cookies.signIn(outgoing, session);
        return reply({ userId: session.userId }, 200, outgoing);
      }

      const current = cookies.read();
      if (!current) throw new RequestError(401, 'Sign in to open your workspace.');
      if (body.action !== 'session' && body.ownerId !== current.userId)
        throw new RequestError(409, 'The signed-in account changed. Reload HQ to continue.');

      function clearRevokedSession(): never {
        outgoing.delete('Set-Cookie');
        cookies.prune(outgoing);
        cookies.invalidate(outgoing);
        throw new RequestError(401, 'Sign in to open your workspace.');
      }

      async function refresh(session: WorkspaceAccountSession) {
        const response = await forward('/auth/v1/token?grant_type=refresh_token', {
          refresh_token: session.refreshToken,
        });
        if ([400, 401, 403].includes(response.status)) clearRevokedSession();
        if (!response.ok) throw upstreamFailure(response.status);
        const renewed = sessionFrom(await response.json());
        if (renewed.userId !== session.userId) clearRevokedSession();
        cookies.refresh(outgoing, renewed);
        return renewed;
      }

      if (body.action === 'sign-out') {
        try {
          const session =
            current.expiresAt <= Math.floor(Date.now() / 1000) ? await refresh(current) : current;
          const response = await forward('/auth/v1/logout?scope=local', {}, session);
          if (!response.ok && response.status !== 401) throw upstreamFailure(response.status);
        } finally {
          // Scope the removal to this session, including after a refresh or upstream error.
          outgoing.delete('Set-Cookie');
          cookies.prune(outgoing);
          cookies.invalidate(outgoing);
        }
        return reply({}, 200, outgoing);
      }

      cookies.prune(outgoing);
      const media = accountMediaAction(body);
      const record = accountRecordAction(body);
      const revokeOthers = body.action === 'sign-out-other-devices';
      const accountOnly = body.action === 'session' || revokeOthers;
      const action = media || record || accountOnly ? undefined : workspaceAction(body);
      let session =
        current.expiresAt <= Math.floor(Date.now() / 1000) + 20 ? await refresh(current) : current;

      async function authorized(send: (auth: WorkspaceAccountSession) => Promise<Response>) {
        const response = await send(session);
        if (await sessionRevoked(response)) clearRevokedSession();
        if (response.status !== 401 || session !== current) return response;
        session = await refresh(session);
        const retried = await send(session);
        if (await sessionRevoked(retried)) clearRevokedSession();
        return retried;
      }

      if (accountOnly || media) {
        // Storage can answer from a CDN and bootstrap does not read a workspace record.
        const checked = await authorized((auth) => forward(checkSessionPath, {}, auth));
        if (!checked.ok) throw upstreamFailure(checked.status);
        await checked.body?.cancel().catch(() => {});
      }

      if (revokeOthers) {
        const revoked = await authorized((auth) =>
          forward('/auth/v1/logout?scope=others', {}, auth),
        );
        if (!revoked.ok) throw upstreamFailure(revoked.status);
        return reply({}, 200, outgoing);
      }

      if (media) {
        const result = await transferAccountMedia(media, session.userId, (path, init) =>
          authorized((auth) => upstream(path, init, auth)),
        );
        if (result.kind === 'put') return reply({ hash: result.hash }, 200, outgoing);
        outgoing.set('Content-Type', 'image/jpeg');
        outgoing.set('Cache-Control', 'no-store');
        outgoing.set('X-Content-Type-Options', 'nosniff');
        outgoing.set('Cross-Origin-Resource-Policy', 'same-origin');
        return new Response(result.bytes, { headers: outgoing });
      }
      const rpc = record ?? action;
      if (!rpc) return reply({ userId: session.userId }, 200, outgoing);
      const response = await authorized((auth) => forward(rpc.path, rpc.body, auth));
      if (!response.ok) throw upstreamFailure(response.status);
      const value: unknown = await response.json();
      return reply(
        rpc.kind === 'read' || rpc.kind === 'save'
          ? workspaceResult(value, rpc.kind)
          : accountRecordResult(value, rpc.kind),
        200,
        outgoing,
      );
    } catch (error) {
      if (error instanceof RequestError)
        return reply({ message: error.message }, error.status, outgoing);
      return reply({ message: 'HQ could not reach its account service.' }, 502, outgoing);
    }
  };
}

export default function workspaceAccount(request: Request): Promise<Response> {
  try {
    return createWorkspaceAccountHandler({
      supabaseUrl: process.env.HQ_SUPABASE_URL ?? '',
      publishableKey: process.env.HQ_SUPABASE_PUBLISHABLE_KEY ?? '',
      sessionKey: process.env.HQ_ACCOUNT_SESSION_KEY ?? '',
      origin: process.env.HQ_ACCOUNT_ORIGIN || undefined,
    })(request);
  } catch {
    return Promise.resolve(reply({ message: 'HQ accounts are unavailable.' }, 503));
  }
}
