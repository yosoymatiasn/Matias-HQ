import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  createSupabaseWorkspaceClient,
  SupabaseWorkspaceError,
} from '../src/persistence/supabase-workspace.ts';
import type { CloudWorkspace, WorkspaceSave } from '../src/persistence/supabase-workspace.ts';

const enabled = process.env.HQ_SUPABASE_INTEGRATION === '1';

function localUrl(value: string | undefined) {
  assert.ok(value, 'Missing local stack URL');
  const url = new URL(value);
  assert.equal(url.protocol, 'http:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.ok(url.port);
  return url.origin;
}

function httpStatus(status: number) {
  return (error: unknown) => error instanceof SupabaseWorkspaceError && error.status === status;
}

function fixture(label: string, previewBytes = 0) {
  return JSON.stringify({
    version: 1,
    areas: [{ id: 'acting', name: 'Acting', tasks: [{ id: 'script', text: label }] }],
    priorities: [],
    tasks: [],
    completions: {},
    exportedExtension: { legacyText: String.fromCharCode(0, 0xd800) },
    media: [
      {
        id: 'headshot',
        image: 'data:image/jpeg;base64,' + Buffer.alloc(previewBytes).toString('base64'),
      },
    ],
  });
}

test(
  'local Supabase isolates account workspaces and serializes competing saves',
  {
    skip: !enabled,
    timeout: 90_000,
  },
  async (t) => {
    const apiUrl = localUrl(process.env.API_URL ?? process.env.SUPABASE_URL);
    const mailUrl = localUrl(process.env.MAILPIT_URL ?? process.env.INBUCKET_URL);
    const publishableKey = process.env.PUBLISHABLE_KEY;
    const secretKey = process.env.SECRET_KEY;
    const cli = process.env.HQ_SUPABASE_TEST_CLI;
    const stack = process.env.HQ_SUPABASE_TEST_STACK ?? 'hq-sync-check';
    assert.ok(publishableKey?.startsWith('sb_publishable_'));
    assert.ok(secretKey?.startsWith('sb_secret_'));
    assert.ok(cli && process.env.SUPABASE_HOME);
    const client = createSupabaseWorkspaceClient(apiUrl, publishableKey!);

    function runSql(sql: string) {
      execFileSync(cli!, ['db', 'query', '--stack', stack, sql], {
        cwd: process.env.HQ_SUPABASE_TEST_PROJECT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    }

    function admin(method: string, path: string, body?: object) {
      return fetch(new URL(path, apiUrl), {
        method,
        headers: { apikey: secretKey!, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
    }

    function accountWorkspace(token: string) {
      return fetch(new URL('/rest/v1/rpc/get_or_create_hq_account_workspace', apiUrl), {
        method: 'POST',
        headers: {
          apikey: publishableKey!,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
    }

    async function openAccountWorkspace(token: string): Promise<CloudWorkspace> {
      const response = await accountWorkspace(token);
      assert.ok(response.ok, `Account workspace provisioning failed (HTTP ${response.status})`);
      return response.json();
    }

    const testIds: string[] = [];
    t.after(async () => {
      for (const id of testIds) {
        runSql(`delete from hq_sync.workspace where owner_id = '${id}'::uuid;`);
        const response = await admin('DELETE', `/auth/v1/admin/users/${id}`);
        assert.ok(response.ok, `Failed to remove a synthetic Auth user (HTTP ${response.status})`);
      }
    });

    const tag = randomUUID();
    async function createUser(label: string) {
      const email = `hq-${label}-${tag}@example.test`;
      const response = await admin('POST', '/auth/v1/admin/users', { email, email_confirm: true });
      assert.ok(response.ok, `Synthetic Auth user creation failed (HTTP ${response.status})`);
      const { id } = await response.json();
      assert.match(id, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
      testIds.push(id);
      return { email, id };
    }

    async function signIn(email: string) {
      await client.requestEmailCode(email);
      const search = new URL('/api/v1/search', mailUrl);
      search.searchParams.set('query', `to:${email}`);
      for (let attempt = 0; attempt < 30; attempt++) {
        const inbox = await fetch(search);
        assert.ok(inbox.ok, `Mail lookup failed (HTTP ${inbox.status})`);
        const { messages } = await inbox.json();
        if (messages.length) {
          const response = await fetch(new URL(`/api/v1/message/${messages[0].ID}`, mailUrl));
          assert.ok(response.ok);
          const { HTML } = await response.json();
          const code =
            typeof HTML === 'string' && HTML.match(/<strong>\s*(\d{6})\s*<\/strong>/)?.[1];
          assert.ok(code, 'Mailpit did not receive an HQ email code.');
          return client.verifyEmailCode(email, code);
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      throw new Error('The email code did not arrive in local Mailpit.');
    }

    const signup = await fetch(new URL('/auth/v1/signup', apiUrl), {
      method: 'POST',
      headers: { apikey: publishableKey!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `hq-public-${tag}@example.test`, password: randomUUID() }),
    });
    assert.equal(signup.status, 422);
    assert.equal((await signup.json()).error_code, 'signup_disabled');

    const owner = await createUser('owner');
    const other = await createUser('other');
    runSql(`insert into hq_sync.workspace (owner_id) values ('${owner.id}'::uuid);`);
    const ownerSession = await signIn(owner.email);
    const otherSession = await signIn(other.email);
    assert.equal(ownerSession.userId, owner.id);
    assert.equal(otherSession.userId, other.id);
    const { accessToken } = ownerSession;
    const directRead = await fetch(new URL('/rest/v1/workspace?select=id', apiUrl), {
      headers: {
        apikey: publishableKey!,
        Authorization: `Bearer ${accessToken}`,
        'Accept-Profile': 'hq_sync',
      },
    });
    assert.equal(directRead.status, 406);

    const empty = await client.read(accessToken);
    assert.equal(empty.revision, 0);
    assert.equal(empty.snapshot, null);

    const otherToken = otherSession.accessToken;
    const create: WorkspaceSave = {
      workspaceId: empty.workspaceId,
      schemaVersion: empty.schemaVersion,
      expectedRevision: 0,
      operationId: randomUUID(),
      snapshot: fixture('First private copy'),
    };
    await assert.rejects(client.read(otherToken), httpStatus(403));
    await assert.rejects(client.save(otherToken, create), httpStatus(403));
    await assert.rejects(client.read('invalid-token'), httpStatus(401));

    for (const [rpc, body] of [
      ['get_hq_workspace', {}],
      ['get_or_create_hq_account_workspace', {}],
      [
        'save_hq_workspace',
        {
          p_workspace_id: create.workspaceId,
          p_expected_revision: create.expectedRevision,
          p_operation_id: create.operationId,
          p_schema_version: create.schemaVersion,
          p_snapshot: create.snapshot,
        },
      ],
    ] as const) {
      const response = await fetch(new URL(`/rest/v1/rpc/${rpc}`, apiUrl), {
        method: 'POST',
        headers: { apikey: publishableKey!, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      assert.ok(
        response.status === 401 || response.status === 403,
        `Anonymous ${rpc} returned ${response.status}`,
      );
    }

    assert.deepEqual(await client.save(accessToken, create), { status: 'saved', revision: 1 });
    assert.deepEqual(await client.save(accessToken, create), { status: 'saved', revision: 1 });
    assert.deepEqual(await client.save(accessToken, { ...create, operationId: randomUUID() }), {
      status: 'conflict',
      revision: 1,
    });
    const first = await client.read(accessToken);
    assert.equal(first.snapshot, create.snapshot);
    assert.equal((await client.read(accessToken, 1)).snapshot, null);
    assert.deepEqual(await openAccountWorkspace(accessToken), first);

    const provisioned = await Promise.all([
      openAccountWorkspace(otherToken),
      openAccountWorkspace(otherToken),
    ]);
    const [otherWorkspace, repeat] = provisioned;
    assert.deepEqual(otherWorkspace, repeat);
    assert.notEqual(otherWorkspace.workspaceId, first.workspaceId);
    assert.equal(otherWorkspace.revision, 0);
    assert.equal(otherWorkspace.snapshot, null);

    const otherWrite = {
      ...create,
      workspaceId: otherWorkspace.workspaceId,
      operationId: randomUUID(),
      snapshot: fixture('Second account copy'),
    };
    assert.deepEqual(await client.save(otherToken, otherWrite), { status: 'saved', revision: 1 });
    await assert.rejects(client.save(otherToken, create), httpStatus(403));
    await assert.rejects(client.save(accessToken, otherWrite), httpStatus(403));
    assert.equal((await client.read(otherToken)).snapshot, otherWrite.snapshot);
    assert.equal((await openAccountWorkspace(accessToken)).snapshot, first.snapshot);

    const anonymous = await createUser('anonymous');
    const anonymousSession = await signIn(anonymous.email);
    const anonymousToken = anonymousSession.accessToken;
    // Model the same authenticated role an anonymous Auth sign-in would get.
    // Keep anonymous sign-ins disabled on the stack itself.
    runSql(`update auth.users set is_anonymous = true where id = '${anonymous.id}'::uuid;`);
    assert.equal((await accountWorkspace(anonymousToken)).status, 403);
    const anonymousWorkspaceId = randomUUID();
    runSql(`
      insert into hq_sync.workspace (id, owner_id)
      values ('${anonymousWorkspaceId}'::uuid, '${anonymous.id}'::uuid);
    `);
    await assert.rejects(client.read(anonymousToken), httpStatus(403));
    await assert.rejects(
      client.save(anonymousToken, { ...create, workspaceId: anonymousWorkspaceId }),
      httpStatus(403),
    );

    const writes = ['Mac note', 'Phone note'].map((label) => ({
      ...create,
      expectedRevision: 1,
      operationId: randomUUID(),
      snapshot: fixture(label),
    }));
    const outcomes = await Promise.all(writes.map((write) => client.save(accessToken, write)));
    assert.deepEqual(outcomes.map((result) => result.status).sort(), ['conflict', 'saved']);
    assert.ok(outcomes.every((result) => result.revision === 2));
    const winningWrite = writes[outcomes.findIndex((result) => result.status === 'saved')];
    assert.equal((await client.read(accessToken)).snapshot, winningWrite.snapshot);
    await assert.rejects(
      client.save(accessToken, { ...winningWrite, snapshot: fixture('Changed replay') }),
      httpStatus(400),
    );

    const fresh = { ...create, expectedRevision: 2, operationId: randomUUID() };
    for (const snapshot of ['{broken', '["not a workspace"]', fixture('Oversized', 3_800_000)]) {
      await assert.rejects(client.save(accessToken, { ...fresh, snapshot }), httpStatus(400));
    }
    await assert.rejects(client.save(accessToken, { ...fresh, schemaVersion: 2 }), httpStatus(400));
    assert.equal((await client.read(accessToken)).revision, 2);
    const photoSnapshot = fixture('Photo-heavy workspace', 1_875_000);
    t.diagnostic(`Gallery snapshot round trip: ${Buffer.byteLength(photoSnapshot)} UTF-8 bytes`);
    assert.deepEqual(await client.save(accessToken, { ...fresh, snapshot: photoSnapshot }), {
      status: 'saved',
      revision: 3,
    });
    assert.equal((await client.read(accessToken)).snapshot, photoSnapshot);
    assert.deepEqual(await client.save(accessToken, winningWrite), {
      status: 'saved',
      revision: 2,
    });
    assert.equal((await client.read(accessToken)).revision, 3);

    const renewed = await client.refreshSession(ownerSession.refreshToken);
    assert.equal(renewed.userId, owner.id);
    await client.signOut(renewed.accessToken);
    await assert.rejects(client.refreshSession(renewed.refreshToken), SupabaseWorkspaceError);
  },
);
