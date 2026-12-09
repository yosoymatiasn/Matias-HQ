import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  createWorkspaceAccountHandler,
  workspaceAccountPath,
} from '../netlify/functions/workspace-account.ts';

const origin = 'https://hq.example.test';
const ownerA = '5517a125-b79e-4032-ad49-4e14992107c1';
const ownerB = '2cde297a-87ba-4c69-ade0-2d1fbc75314f';
const workspaceId = '32029cb5-50db-42f3-a387-acd412777b34';
const operationId = '42c38f77-cab5-49a7-a439-10b213dee27d';

function auth(ownerId: string, accessToken: string, expiresAt?: number) {
  return {
    user: { id: ownerId, is_anonymous: false },
    access_token: accessToken,
    refresh_token: 'refresh-' + accessToken,
    expires_at: expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
  };
}

function head(snapshot: string | null = null) {
  return { workspaceId, schemaVersion: 1, revision: 0, snapshot, updatedAt: null };
}

function harness(
  upstream: (request: {
    path: string;
    body: unknown;
    bearer: string | null;
    headers: Headers;
    method?: string;
  }) => Response,
  checkSession?: (bearer: string | null) => Response,
) {
  const calls: string[] = [];
  const sessionChecks: (string | null)[] = [];
  const handler = createWorkspaceAccountHandler(
    {
      supabaseUrl: 'https://db.example.test',
      publishableKey: 'sb_publishable_synthetic',
      sessionKey: Buffer.alloc(32, 17).toString('base64url'),
      origin,
    },
    async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.origin, 'https://db.example.test');
      const path = url.pathname + url.search;
      const headers = new Headers(init?.headers);
      if (path === '/rest/v1/rpc/check_hq_account_session') {
        const bearer = headers.get('Authorization');
        sessionChecks.push(bearer);
        return checkSession?.(bearer) ?? Response.json(null);
      }
      calls.push(path);
      return upstream({
        path,
        body:
          headers.get('Content-Type') === 'application/json'
            ? JSON.parse(String(init?.body))
            : init?.body,
        bearer: headers.get('Authorization'),
        headers,
        method: init?.method,
      });
    },
  );
  const send = (body: object, jar: Record<string, string> = {}, headers: HeadersInit = {}) =>
    handler(
      new Request(origin + workspaceAccountPath, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          Cookie: Object.entries(jar)
            .map(([name, value]) => name + '=' + value)
            .join('; '),
          ...headers,
        },
        body: JSON.stringify(body),
      }),
    );

  return { send, calls, sessionChecks };
}

test('hosted requests require the configured deployment origin', async () => {
  const config = {
    supabaseUrl: 'https://db.example.test',
    publishableKey: 'sb_publishable_synthetic',
    sessionKey: Buffer.alloc(32, 17).toString('base64url'),
  };
  const forward = async () => assert.fail('A rejected origin must not reach Supabase');
  const preview = 'https://preview.example.test';
  const request = () =>
    new Request(preview + workspaceAccountPath, {
      method: 'POST',
      headers: { Origin: preview, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'session' }),
    });
  assert.equal((await createWorkspaceAccountHandler(config, forward)(request())).status, 503);
  assert.equal(
    (await createWorkspaceAccountHandler({ ...config, origin }, forward)(request())).status,
    403,
  );
});

function updateCookies(response: Response, jar: Record<string, string>) {
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    const delimiter = pair.indexOf('=');
    const name = pair.slice(0, delimiter);
    if (cookie.includes('; Max-Age=0;')) delete jar[name];
    else jar[name] = pair.slice(delimiter + 1);
  }
}

test('the gateway ignores forged origins, leaves invite status private and keeps session tokens off the client API', async () => {
  const { send, calls } = harness(({ path, body }) => {
    if (path === '/auth/v1/otp') {
      assert.deepEqual(body, { email: 'casey@example.test', create_user: false });
      return new Response(null, { status: 422 });
    }
    assert.equal(path, '/auth/v1/verify');
    assert.deepEqual(body, { email: 'casey@example.test', token: '123456', type: 'email' });
    return Response.json(auth(ownerA, 'private-account-token'));
  });
  const start = { action: 'request-code', email: 'casey@example.test' };
  assert.equal((await send(start, {}, { Origin: 'https://evil.example.test' })).status, 403);
  assert.equal((await send(start, {}, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await send({ action: 'session' })).status, 401);
  assert.deepEqual(calls, []);
  const requested = await send(start);
  assert.equal(requested.status, 200);
  assert.deepEqual(await requested.json(), {});

  const verified = await send({ ...start, action: 'verify-code', code: '123456' });
  assert.deepEqual(await verified.json(), { userId: ownerA });
  assert.equal(verified.headers.get('Cache-Control'), 'no-store');
  const cookies = verified.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  for (const cookie of cookies) {
    assert.match(cookie, /^__Host-hq-account/);
    assert.match(cookie, /;\s*HttpOnly;/);
    assert.match(cookie, /;\s*SameSite=Strict;/);
    assert.match(cookie, /;\s*Secure$/);
    assert.doesNotMatch(cookie, /private-account-token/);
  }
  const jar = {};
  updateCookies(verified, jar);
  assert.deepEqual(await (await send({ action: 'session' }, jar)).json(), { userId: ownerA });
  assert.deepEqual(calls, ['/auth/v1/otp', '/auth/v1/verify']);
});

test('a switched or tampered session never forwards a workspace action on behalf of the stale account', async () => {
  const { send, calls } = harness(({ path, body, bearer }) => {
    if (path === '/auth/v1/verify') {
      const email = (body as { email: string }).email;
      return Response.json(
        email === 'casey@example.test' ? auth(ownerA, 'access-a') : auth(ownerB, 'access-b'),
      );
    }
    assert.equal(path, '/rest/v1/rpc/get_or_create_hq_account_workspace');
    assert.equal(bearer, 'Bearer access-b');
    return Response.json({ ...head('{"private":"owner-b"}'), secretField: 'omitted' });
  });
  const verify = (email: string, jar: Record<string, string>) =>
    send({ action: 'verify-code', email, code: '123456' }, jar);
  const jar: Record<string, string> = {};
  updateCookies(await verify('casey@example.test', jar), jar);
  updateCookies(await verify('jordan@example.test', jar), jar);
  const stale = await send({ action: 'open', ownerId: ownerA }, jar);
  assert.equal(stale.status, 409);
  assert.deepEqual(calls, ['/auth/v1/verify', '/auth/v1/verify']);
  const current = await send({ action: 'open', ownerId: ownerB }, jar);
  assert.deepEqual(await current.json(), head('{"private":"owner-b"}'));

  const stored = Object.keys(jar).find((name) => name !== '__Host-hq-account')!;
  jar[stored] = (jar[stored][0] === 'A' ? 'B' : 'A') + jar[stored].slice(1);
  assert.equal((await send({ action: 'read', ownerId: ownerB }, jar)).status, 401);
  assert.equal(calls.length, 3);
});

test('email-code sign-in refuses anonymous accounts', async () => {
  const { send } = harness(() =>
    Response.json({
      ...auth(ownerA, 'should-never-be-stored'),
      user: { id: ownerA, is_anonymous: true },
    }),
  );
  const verified = await send({
    action: 'verify-code',
    email: 'casey@example.test',
    code: '123456',
  });
  assert.equal(verified.status, 401);
  assert.deepEqual(verified.headers.getSetCookie(), []);
});

test('refresh keeps its original cookie scope, save keeps its operation ID, and sign-out revokes the selected session', async () => {
  const { send, calls } = harness(({ path, body, bearer }) => {
    if (path === '/auth/v1/verify') {
      return Response.json(
        (body as { email: string }).email === 'casey@example.test'
          ? auth(ownerA, 'expired-a', 1)
          : auth(ownerB, 'access-b'),
      );
    }
    if (path === '/auth/v1/token?grant_type=refresh_token') {
      assert.deepEqual(body, { refresh_token: 'refresh-expired-a' });
      return Response.json(auth(ownerA, 'renewed-a'));
    }
    if (path === '/rest/v1/rpc/save_hq_workspace') {
      assert.equal(bearer, 'Bearer renewed-a');
      assert.deepEqual(body, {
        p_workspace_id: workspaceId,
        p_schema_version: 1,
        p_expected_revision: 0,
        p_operation_id: operationId,
        p_snapshot: '{"task":"Take a walk"}',
      });
      return Response.json({ status: 'saved', revision: 1, other: false });
    }
    assert.equal(path, '/auth/v1/logout?scope=local');
    assert.equal(bearer, 'Bearer access-b');
    return new Response(null, { status: 204 });
  });
  const verify = (email: string, jar: Record<string, string>) =>
    send({ action: 'verify-code', email, code: '123456' }, jar);
  const jar: Record<string, string> = {};
  updateCookies(await verify('casey@example.test', jar), jar);
  const saved = await send(
    {
      action: 'save',
      ownerId: ownerA,
      write: {
        workspaceId,
        schemaVersion: 1,
        expectedRevision: 0,
        operationId,
        snapshot: '{"task":"Take a walk"}',
      },
    },
    jar,
  );
  assert.deepEqual(await saved.json(), { status: 'saved', revision: 1 });
  const renewal = saved.headers.getSetCookie();
  assert.equal(renewal.length, 1);
  assert.match(renewal[0], /^__Host-hq-account-/);

  updateCookies(await verify('jordan@example.test', jar), jar);
  updateCookies(saved, jar); // Deliver the old account's response after the new sign-in.
  assert.deepEqual(await (await send({ action: 'session' }, jar)).json(), { userId: ownerB });
  const signedOut = await send({ action: 'sign-out', ownerId: ownerB }, jar);
  assert.equal(signedOut.status, 200);
  updateCookies(signedOut, jar);
  assert.equal((await send({ action: 'session' }, jar)).status, 401);
  assert.deepEqual(calls, [
    '/auth/v1/verify',
    '/auth/v1/token?grant_type=refresh_token',
    '/rest/v1/rpc/save_hq_workspace',
    '/auth/v1/verify',
    '/auth/v1/logout?scope=local',
  ]);
});

test('malformed or oversized workspace requests fail before reaching the workspace API', async () => {
  const { send, calls } = harness(() => Response.json(auth(ownerA, 'access-a')));
  const jar = {};
  updateCookies(
    await send({ action: 'verify-code', email: 'casey@example.test', code: '123456' }),
    jar,
  );
  assert.equal(
    (await send({ action: 'read', ownerId: ownerA, knownRevision: -1 }, jar)).status,
    400,
  );
  assert.equal(
    (
      await send(
        {
          action: 'save',
          ownerId: ownerA,
          write: {
            workspaceId,
            schemaVersion: 1,
            expectedRevision: 0,
            operationId,
            snapshot: 'é'.repeat(2_500_001),
          },
        },
        jar,
      )
    ).status,
    413,
  );
  assert.deepEqual(calls, ['/auth/v1/verify']);
});

test('a rejected bearer can be renewed, but the renewed identity must match', async () => {
  let refreshAs = ownerA;
  const { send, calls } = harness(({ path, bearer }) => {
    if (path === '/auth/v1/verify') return Response.json(auth(ownerA, 'original-token'));
    if (path === '/auth/v1/token?grant_type=refresh_token')
      return Response.json(auth(refreshAs, 'renewed-token'));
    assert.equal(path, '/rest/v1/rpc/get_hq_workspace');
    return bearer === 'Bearer original-token'
      ? new Response(null, { status: 401 })
      : Response.json(head());
  });
  const jar = {};
  updateCookies(
    await send({ action: 'verify-code', email: 'casey@example.test', code: '123456' }),
    jar,
  );
  assert.deepEqual(await (await send({ action: 'read', ownerId: ownerA }, jar)).json(), head());
  assert.deepEqual(calls.slice(1), [
    '/rest/v1/rpc/get_hq_workspace',
    '/auth/v1/token?grant_type=refresh_token',
    '/rest/v1/rpc/get_hq_workspace',
  ]);
  refreshAs = ownerB;
  const mismatch = await send({ action: 'read', ownerId: ownerA }, jar);
  assert.equal(mismatch.status, 401);
  assert.deepEqual(calls.slice(4), [
    '/rest/v1/rpc/get_hq_workspace',
    '/auth/v1/token?grant_type=refresh_token',
  ]);
  updateCookies(mismatch, jar);
  assert.equal((await send({ action: 'session' }, jar)).status, 401);
});

test('a delayed refresh cannot resurrect a signed-out session, and the next sign-in removes its cookies', async () => {
  const { send } = harness(({ path, body, bearer }) => {
    if (path === '/auth/v1/verify') {
      return Response.json(
        (body as { email: string }).email === 'casey@example.test'
          ? auth(ownerA, 'expired-a', 1)
          : auth(ownerB, 'access-b'),
      );
    }
    if (path === '/auth/v1/token?grant_type=refresh_token')
      return Response.json(auth(ownerA, 'renewed-a'));
    if (path === '/auth/v1/logout?scope=local') {
      assert.equal(bearer, 'Bearer renewed-a');
      return new Response(null, { status: 204 });
    }
    assert.equal(path, '/rest/v1/rpc/get_hq_workspace');
    return Response.json(head());
  });
  const verify = (email: string, jar: Record<string, string>) =>
    send({ action: 'verify-code', email, code: '123456' }, jar);
  const jar: Record<string, string> = {};
  updateCookies(await verify('casey@example.test', jar), jar);
  const selector = jar['__Host-hq-account'];
  const delayed = await send({ action: 'read', ownerId: ownerA }, jar);
  assert.equal(delayed.status, 200);

  const signedOut = await send({ action: 'sign-out', ownerId: ownerA }, jar);
  assert.equal(signedOut.status, 200);
  updateCookies(signedOut, jar);
  assert.equal((await send({ action: 'session' }, jar)).status, 401);
  updateCookies(delayed, jar);
  assert.equal((await send({ action: 'session' }, jar)).status, 401);
  assert.equal(jar['__Host-hq-account-closed-' + selector], '1');

  updateCookies(await verify('jordan@example.test', jar), jar);
  assert.equal(Object.keys(jar).length, 2);
  updateCookies(signedOut, jar); // An outstanding old sign-out cannot sign out the new account.
  const reopened = await send({ action: 'session' }, jar);
  assert.deepEqual(await reopened.json(), { userId: ownerB });
  updateCookies(reopened, jar);
  assert.equal(Object.keys(jar).length, 2);
});

test('an unavailable auth service cannot leave the browser signed in after sign-out', async () => {
  const { send } = harness(({ path }) =>
    path === '/auth/v1/verify'
      ? Response.json(auth(ownerA, 'access-a'))
      : new Response(null, { status: 503 }),
  );
  const jar = {};
  updateCookies(
    await send({ action: 'verify-code', email: 'casey@example.test', code: '123456' }),
    jar,
  );

  const signedOut = await send({ action: 'sign-out', ownerId: ownerA }, jar);
  assert.equal(signedOut.status, 502);
  updateCookies(signedOut, jar);
  assert.equal((await send({ action: 'session' }, jar)).status, 401);
});

test('record pages, versioned edits and idempotent import batches reach the expected owner-bound RPCs', async () => {
  const row = { key: 'task:call', version: 4, value: { text: 'Call the office' } };
  const missing = { key: 'note:missing', version: 0, value: null };
  const { send, calls } = harness(({ path, body, bearer }) => {
    if (path === '/auth/v1/verify') return Response.json(auth(ownerA, 'access-a'));
    assert.equal(bearer, 'Bearer access-a');
    switch (path) {
      case '/rest/v1/rpc/get_hq_workspace_records':
        assert.deepEqual(body, { p_cursor: 3, p_limit: 128 });
        return Response.json({
          workspaceId,
          cursor: 4,
          headCursor: 5,
          hasMore: false,
          migrationRevision: null,
          records: [{ ...row, serverOnly: true }],
          serverOnly: true,
        });
      case '/rest/v1/rpc/save_hq_workspace_records':
        if (body && typeof body === 'object' && 'p_expected_cursor' in body) {
          assert.deepEqual(body, {
            p_workspace_id: workspaceId,
            p_operation_id: operationId,
            p_expected_cursor: 0,
            p_changes: [],
          });
          return Response.json({ status: 'conflict', records: [] });
        }
        assert.deepEqual(body, {
          p_workspace_id: workspaceId,
          p_operation_id: operationId,
          p_changes: [{ key: 'note:missing', expectedVersion: 13, value: null }],
        });
        return Response.json({ status: 'conflict', records: [missing] });
      case '/rest/v1/rpc/save_hq_workspace_record_batch':
        assert.deepEqual(body, {
          p_workspace_id: workspaceId,
          p_operation_id: operationId,
          p_batch_index: 1,
          p_final: true,
          p_changes: [{ key: row.key, expectedVersion: 0, value: row.value }],
        });
        return Response.json({
          status: 'saved',
          stamps: [{ key: row.key, version: row.version, other: false }],
        });
      case '/rest/v1/rpc/import_hq_workspace_records':
        assert.deepEqual(body, {
          p_workspace_id: workspaceId,
          p_operation_id: operationId,
          p_legacy_revision: 2,
          p_batch_index: 1,
          p_final: true,
          p_records: [],
        });
        return Response.json({ status: 'ready', other: false });
      default:
        return assert.fail('Unexpected account RPC');
    }
  });
  const jar = {};
  updateCookies(
    await send({ action: 'verify-code', email: 'casey@example.test', code: '123456' }),
    jar,
  );
  const read = { action: 'records-read', ownerId: ownerA, cursor: 3, limit: 128 };
  assert.equal((await send({ ...read, limit: 129 }, jar)).status, 400);
  assert.equal((await send({ ...read, cursor: Number.MAX_SAFE_INTEGER + 1 }, jar)).status, 400);
  assert.equal((await send({ ...read, ownerId: ownerB }, jar)).status, 409);
  assert.equal(calls.length, 1);
  assert.deepEqual(await (await send(read, jar)).json(), {
    workspaceId,
    cursor: 4,
    headCursor: 5,
    hasMore: false,
    migrationRevision: null,
    records: [row],
  });
  const save = { action: 'records-save', ownerId: ownerA, workspaceId, operationId };
  assert.equal((await send({ ...save, changes: [] }, jar)).status, 400);
  assert.equal((await send({ ...save, changes: [], expectedCursor: -1 }, jar)).status, 400);
  assert.deepEqual(await (await send({ ...save, changes: [], expectedCursor: 0 }, jar)).json(), {
    status: 'conflict',
    records: [],
  });
  assert.equal(
    (
      await send(
        {
          ...save,
          changes: [{ key: 'é'.repeat(81), expectedVersion: 0, value: null }],
        },
        jar,
      )
    ).status,
    400,
  );
  assert.deepEqual(
    await (
      await send(
        {
          ...save,
          changes: [{ key: 'note:missing', expectedVersion: 13, value: null }],
        },
        jar,
      )
    ).json(),
    { status: 'conflict', records: [missing] },
  );
  assert.deepEqual(
    await (
      await send(
        {
          ...save,
          action: 'records-save-batch',
          batchIndex: 1,
          final: true,
          changes: [{ key: row.key, expectedVersion: 0, value: row.value }],
        },
        jar,
      )
    ).json(),
    { status: 'saved', stamps: [{ key: row.key, version: row.version }] },
  );
  assert.deepEqual(
    await (
      await send(
        {
          action: 'records-import',
          ownerId: ownerA,
          workspaceId,
          operationId,
          legacyRevision: 2,
          batchIndex: 1,
          final: true,
          records: [],
        },
        jar,
      )
    ).json(),
    { status: 'ready' },
  );
  assert.deepEqual(calls, [
    '/auth/v1/verify',
    '/rest/v1/rpc/get_hq_workspace_records',
    '/rest/v1/rpc/save_hq_workspace_records',
    '/rest/v1/rpc/save_hq_workspace_records',
    '/rest/v1/rpc/save_hq_workspace_record_batch',
    '/rest/v1/rpc/import_hq_workspace_records',
  ]);
});

const smallPreview = Buffer.from(
  '/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAAqADAAQAAAABAAAAAgAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAgACAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAExMTExMTIBMTIC0gICAtPS0tLS09TT09PT09TV1NTU1NTU1dXV1dXV1dXXBwcHBwcIODg4ODk5OTk5OTk5OTk//bAEMBFxgYJSMlQCMjQJloVWiZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmf/dAAQAAf/aAAwDAQACEQMRAD8A7GiiikB//9k=',
  'base64',
);

test('the private media route keeps JPEG bytes owner-scoped, immutable, and safe to retry', async () => {
  const hash = createHash('sha256').update(smallPreview).digest('hex');
  const key = '/hq-account-media/' + ownerA + '/' + hash + '.jpg';
  const upload = '/storage/v1/object' + key;
  const download = '/storage/v1/object/authenticated' + key;
  let stored = false;
  let damaged = false;
  const { send, calls } = harness(({ path, bearer, body, headers, method }) => {
    if (path === '/auth/v1/verify') return Response.json(auth(ownerA, 'access-a'));
    assert.equal(bearer, 'Bearer access-a');
    if (path === upload) {
      assert.equal(method, 'POST');
      assert.equal(headers.get('Content-Type'), 'image/jpeg');
      assert.equal(headers.get('x-upsert'), 'false');
      assert.equal(headers.get('Cache-Control'), 'no-store, max-age=0');
      assert.deepEqual(body, smallPreview);
      if (stored) return Response.json({ error: 'Asset already exists' }, { status: 400 });
      stored = true;
      return Response.json({ Key: key });
    }
    assert.equal(path, download);
    assert.equal(method, 'GET');
    assert.equal(body, undefined);
    if (!stored) return Response.json({ statusCode: '404', error: 'not_found' }, { status: 400 });
    return new Response(damaged ? Buffer.alloc(smallPreview.length) : smallPreview);
  });
  const jar = {};
  updateCookies(
    await send({ action: 'verify-code', email: 'casey@example.test', code: '123456' }),
    jar,
  );
  const get = { action: 'media-get', ownerId: ownerA, hash };
  const put = {
    action: 'media-put',
    ownerId: ownerA,
    hash,
    dataUrl: 'data:image/jpeg;base64,' + smallPreview.toString('base64'),
  };
  assert.equal((await send(get)).status, 401);
  assert.equal((await send(get, jar, { Origin: 'https://other.example.test' })).status, 403);
  assert.equal((await send({ ...put, ownerId: ownerB }, jar)).status, 409);
  assert.equal((await send({ ...put, hash: '0'.repeat(64) }, jar)).status, 400);
  assert.equal((await send({ ...get, hash: '../' + hash }, jar)).status, 400);
  assert.equal((await send({ ...put, dataUrl: put.dataUrl + '!' }, jar)).status, 400);
  assert.deepEqual(calls, ['/auth/v1/verify']);
  assert.equal((await send(get, jar)).status, 404);

  assert.deepEqual(await (await send(put, jar)).json(), { hash });
  assert.deepEqual(await (await send(put, jar)).json(), { hash });
  const opened = await send(get, jar);
  assert.equal(opened.status, 200);
  assert.equal(opened.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(opened.headers.get('Cache-Control'), 'no-store');
  assert.equal(opened.headers.get('Cross-Origin-Resource-Policy'), 'same-origin');
  assert.deepEqual(Buffer.from(await opened.arrayBuffer()), smallPreview);
  damaged = true;
  assert.equal((await send(get, jar)).status, 502);
  assert.deepEqual(calls.slice(1), [download, upload, upload, download, download, download]);
});

test('signing out other devices keeps the current device and rejects the revoked session before refresh or media access', async () => {
  let othersRevoked = false;
  const denial = () =>
    Response.json({ code: 'PT401', message: 'HQ account session revoked' }, { status: 401 });
  const revoked = (bearer: string | null) => othersRevoked && bearer === 'Bearer other-device';
  const { send, calls, sessionChecks } = harness(
    ({ path, body, bearer }) => {
      if (path === '/auth/v1/verify') {
        const { email, token } = body as { email: string; token: string };
        return Response.json(
          email === 'jordan@example.test'
            ? auth(ownerB, 'another-account')
            : auth(ownerA, token === '123456' ? 'current-device' : 'other-device'),
        );
      }
      if (path === '/auth/v1/logout?scope=others') {
        assert.equal(bearer, 'Bearer current-device');
        othersRevoked = true;
        return new Response(null, { status: 204 });
      }
      assert.equal(path, '/rest/v1/rpc/get_hq_workspace_records');
      assert.ok(revoked(bearer));
      return denial();
    },
    (bearer) => (revoked(bearer) ? denial() : Response.json(null)),
  );
  async function signedIn(email: string, code: string) {
    const jar = {};
    updateCookies(await send({ action: 'verify-code', email, code }), jar);
    return jar;
  }
  const current = await signedIn('casey@example.test', '123456');
  const other = await signedIn('casey@example.test', '654321');
  const separate = await signedIn('jordan@example.test', '123456');
  const action = { action: 'sign-out-other-devices', ownerId: ownerA };
  assert.equal((await send(action, separate)).status, 409);
  assert.equal(
    (await send(action, current, { Origin: 'https://elsewhere.example.test' })).status,
    403,
  );
  const signedOut = await send(action, current);
  assert.equal(signedOut.status, 200);
  assert.deepEqual(await signedOut.json(), {});
  assert.equal(signedOut.headers.getSetCookie().length, 0);
  assert.deepEqual(await (await send({ action: 'session' }, current)).json(), { userId: ownerA });
  assert.deepEqual(await (await send({ action: 'session' }, separate)).json(), { userId: ownerB });

  const record = await send(
    { action: 'records-read', ownerId: ownerA, cursor: 0, limit: 24 },
    other,
  );
  assert.equal(record.status, 401);
  assert.match(record.headers.getSetCookie().join(' '), /Max-Age=0/);
  const bootstrap = await send({ action: 'session' }, other);
  assert.equal(bootstrap.status, 401);
  assert.match(bootstrap.headers.getSetCookie().join(' '), /Max-Age=0/);
  const media = await send({ action: 'media-get', ownerId: ownerA, hash: '0'.repeat(64) }, other);
  assert.equal(media.status, 401);
  assert.match(media.headers.getSetCookie().join(' '), /Max-Age=0/);
  updateCookies(record, other);
  assert.equal((await send({ action: 'session' }, other)).status, 401);
  assert.deepEqual(calls.slice(3), [
    '/auth/v1/logout?scope=others',
    '/rest/v1/rpc/get_hq_workspace_records',
  ]);
  assert.deepEqual(sessionChecks, [
    'Bearer current-device',
    'Bearer current-device',
    'Bearer another-account',
    'Bearer other-device',
    'Bearer other-device',
  ]);
});
