import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  createSupabaseWorkspaceClient,
  SupabaseWorkspaceError,
} from '../src/persistence/supabase-workspace.ts';

test(
  'record sync isolates owners, migrates legacy data, and serializes atomic changes',
  {
    skip: process.env.HQ_SUPABASE_INTEGRATION !== '1',
    timeout: 90_000,
  },
  async (t) => {
    const api = new URL(process.env.API_URL ?? process.env.SUPABASE_URL ?? '');
    assert.equal(api.protocol, 'http:');
    assert.equal(api.hostname, '127.0.0.1');
    assert.ok(api.port);
    const publishable = process.env.PUBLISHABLE_KEY;
    const secret = process.env.SECRET_KEY;
    const cli = process.env.HQ_SUPABASE_TEST_CLI;
    const stack = process.env.HQ_SUPABASE_TEST_STACK ?? 'hq-sync-check';
    assert.ok(publishable?.startsWith('sb_publishable_'));
    assert.ok(secret?.startsWith('sb_secret_'));
    assert.ok(cli && process.env.SUPABASE_HOME);
    const client = createSupabaseWorkspaceClient(api.origin, publishable!);
    const users: string[] = [];

    async function admin(path: string, method: string, body?: object) {
      const response = await fetch(new URL(path, api), {
        method,
        headers: { apikey: secret!, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
      assert.ok(response.ok, 'Synthetic account request failed (HTTP ' + response.status + ')');
      return response;
    }

    t.after(async () => {
      for (const id of users) {
        execFileSync(
          cli!,
          [
            'db',
            'query',
            '--stack',
            stack,
            "delete from hq_sync.workspace where owner_id = '" + id + "'::uuid;",
          ],
          {
            cwd: process.env.HQ_SUPABASE_TEST_PROJECT,
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
        await admin('/auth/v1/admin/users/' + id, 'DELETE');
      }
    });

    async function signIn(label: string) {
      const email = 'hq-records-' + label + '-' + randomUUID() + '@example.test';
      const password = randomUUID();
      const { id } = await (
        await admin('/auth/v1/admin/users', 'POST', {
          email,
          password,
          email_confirm: true,
        })
      ).json();
      assert.match(id, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
      users.push(id);
      const session = await client.signInWithPassword(email, password);
      return session.accessToken;
    }

    async function response(rpc: string, body: object, token?: string) {
      const headers = new Headers({ apikey: publishable!, 'Content-Type': 'application/json' });
      if (token) headers.set('Authorization', 'Bearer ' + token);
      return fetch(new URL('/rest/v1/rpc/' + rpc, api), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    }

    async function call(rpc: string, body: object, token: string, expected = 200) {
      const result = await response(rpc, body, token);
      if (result.status !== expected) {
        const { code, message } = await result.json();
        assert.equal(result.status, expected, rpc + ': ' + code + ' ' + message);
      }
      return result.json();
    }

    const get = (token: string, cursor = 0, limit = 128) =>
      call('get_hq_workspace_records', { p_cursor: cursor, p_limit: limit }, token);
    const change = (key: string, expectedVersion: number, value: object | null) => ({
      key,
      expectedVersion,
      value,
    });
    const entry = (key: string, value: object) => ({ key, value });
    const owner = await signIn('owner');
    const other = await signIn('other');
    const [first, duplicateFirst] = await Promise.all([get(owner), get(owner)]);
    assert.deepEqual(duplicateFirst, first);
    assert.deepEqual(first, {
      workspaceId: first.workspaceId,
      cursor: 0,
      headCursor: 0,
      hasMore: false,
      migrationRevision: 0,
      records: [],
    });
    assert.notEqual((await get(other)).workspaceId, first.workspaceId);
    const workspaceId = first.workspaceId;
    const importOp = (
      id: string,
      batch: number,
      final: boolean,
      records: object[],
      revision = 2,
    ) => ({
      p_workspace_id: workspaceId,
      p_operation_id: id,
      p_legacy_revision: revision,
      p_batch_index: batch,
      p_final: final,
      p_records: records,
    });
    const saveOp = (changes: object[], id: string = randomUUID()) => ({
      p_workspace_id: workspaceId,
      p_operation_id: id,
      p_changes: changes,
    });
    const batchOp = (id: string, index: number, final: boolean, changes: object[]) => ({
      ...saveOp(changes, id),
      p_batch_index: index,
      p_final: final,
    });
    const importRpc = 'import_hq_workspace_records';
    const saveRpc = 'save_hq_workspace_records';
    const batchRpc = 'save_hq_workspace_record_batch';
    const head = await client.read(owner);
    const legacy = {
      workspaceId,
      schemaVersion: head.schemaVersion,
      expectedRevision: 0,
      operationId: randomUUID(),
      snapshot: '{"title":"legacy first save"}',
    };
    await client.save(owner, legacy);

    const previous = randomUUID();
    const migration = randomUUID();
    const oldStart = importOp(previous, 0, false, [entry('note:old', { text: 'old' })], 1);
    const nextStart = importOp(migration, 0, false, [entry('note:a', { text: 'first' })]);
    assert.deepEqual(await call(importRpc, oldStart, owner), { status: 'pending' });
    assert.deepEqual((await get(owner)).records, []);
    const finalLegacy = {
      ...legacy,
      operationId: randomUUID(),
      expectedRevision: 1,
      snapshot: '{"title":"legacy final save"}',
    };
    await client.save(owner, finalLegacy);
    assert.deepEqual(await call(importRpc, importOp(previous, 1, true, [], 1), owner), {
      status: 'conflict',
    });
    assert.deepEqual(await call(importRpc, nextStart, owner), { status: 'pending' });
    assert.deepEqual(await call(importRpc, nextStart, owner), { status: 'pending' });
    assert.deepEqual(await call(importRpc, importOp(previous, 1, true, [], 2), owner), {
      status: 'conflict',
    });
    assert.equal((await get(owner)).migrationRevision, 2);
    assert.deepEqual((await get(owner)).records, []);
    const activate = importOp(migration, 1, true, [entry('task:a', { text: 'second' })]);
    assert.deepEqual(await call(importRpc, activate, owner), { status: 'ready' });
    assert.deepEqual(await call(importRpc, activate, owner), { status: 'ready' });
    assert.deepEqual(await get(owner, 0, 1), {
      workspaceId,
      cursor: 1,
      headCursor: 2,
      hasMore: true,
      migrationRevision: null,
      records: [{ key: 'note:a', version: 1, value: { text: 'first' } }],
    });
    assert.deepEqual((await get(owner, 1)).records, [
      { key: 'task:a', version: 2, value: { text: 'second' } },
    ]);
    assert.equal((await client.read(owner)).snapshot, finalLegacy.snapshot);
    await assert.rejects(
      client.save(owner, { ...finalLegacy, expectedRevision: 2, operationId: randomUUID() }),
      (error: unknown) => error instanceof SupabaseWorkspaceError && error.status === 400,
    );

    const removal = saveOp([change('task:a', 2, null)]);
    const race = await Promise.all([
      call(saveRpc, removal, owner),
      call(saveRpc, saveOp([change('task:a', 2, { text: 'competing' })]), owner),
    ]);
    assert.deepEqual(race.map(({ status }) => status).sort(), ['conflict', 'saved']);
    const latestTask = (await get(owner, 2)).records[0];
    assert.equal(latestTask.version, 3);
    const firstDiscarded = saveOp([
      change('task:a', 2, null),
      change('note:unwritten', 0, { text: 'no partial commit' }),
    ]);
    const rejected = await call(saveRpc, firstDiscarded, owner);
    assert.equal(rejected.status, 'conflict');
    assert.deepEqual(rejected.records, [latestTask]);
    assert.deepEqual((await get(owner, 3)).records, []);
    const tombstone = await call(saveRpc, saveOp([change('task:a', 3, null)]), owner);
    assert.deepEqual(tombstone.records, [{ key: 'task:a', version: 4, value: null }]);
    assert.deepEqual((await get(owner, 3)).records, tombstone.records);
    assert.deepEqual(await call(saveRpc, firstDiscarded, owner), rejected);

    const bulkId = randomUUID();
    const bulkChanges = Array.from({ length: 128 }, (_, index) =>
      change('note:restore-' + index, 0, { text: 'backup entry ' + index }),
    );
    const stage = batchOp(bulkId, 0, false, bulkChanges);
    assert.deepEqual(await call(batchRpc, stage, owner), { status: 'pending' });
    assert.deepEqual(await call(batchRpc, stage, owner), { status: 'pending' });
    assert.deepEqual((await get(owner, 4)).records, []);
    const finish = batchOp(bulkId, 1, true, [
      change('note:restore-last', 0, { text: 'final backup entry' }),
    ]);
    const result = await call(batchRpc, finish, owner);
    assert.equal(result.status, 'saved');
    assert.equal(result.stamps.length, 129);
    assert.deepEqual(result.stamps[128], { key: 'note:restore-last', version: 133 });
    const newer = await call(
      saveRpc,
      saveOp([change('note:restore-last', 133, { text: 'newer edit' })]),
      owner,
    );
    assert.equal(newer.records[0].version, 134);
    assert.deepEqual(await call(batchRpc, finish, owner), result);

    const stagedConflictId = randomUUID();
    await call(
      batchRpc,
      batchOp(stagedConflictId, 0, false, [change('note:a', 1, { text: 'backup' })]),
      owner,
    );
    // Starting a new staged operation must not hide an earlier operation’s committed receipt.
    assert.deepEqual(await call(batchRpc, stage, owner), { status: 'pending' });
    assert.deepEqual(await call(batchRpc, finish, owner), result);
    await call(saveRpc, saveOp([change('note:a', 1, { text: 'other-device change' })]), owner);
    const stagedConflict = batchOp(stagedConflictId, 1, true, [
      change('note:unexpected', 0, { text: 'do not write' }),
    ]);
    assert.deepEqual(await call(batchRpc, stagedConflict, owner), { status: 'conflict' });
    assert.deepEqual((await get(owner, 134)).records, [
      { key: 'note:a', version: 135, value: { text: 'other-device change' } },
    ]);

    const largeValue = { text: 'x'.repeat(2_600_000) };
    await call(saveRpc, saveOp([change('note:large-a', 0, largeValue)]), owner);
    await call(saveRpc, saveOp([change('note:large-b', 0, largeValue)]), owner);
    const firstLargePage = await get(owner, 135);
    assert.equal(firstLargePage.headCursor, 137);
    assert.equal(firstLargePage.cursor, 136);
    assert.equal(firstLargePage.hasMore, true);
    assert.deepEqual(
      firstLargePage.records.map(({ key }: { key: string }) => key),
      ['note:large-a'],
    );
    const secondLargePage = await get(owner, firstLargePage.cursor);
    assert.equal(secondLargePage.cursor, 137);
    assert.equal(secondLargePage.hasMore, false);
    assert.equal(secondLargePage.records[0].key, 'note:large-b');
    const largeConflict = await call(
      saveRpc,
      saveOp([change('note:large-a', 0, null), change('note:large-b', 0, null)]),
      owner,
    );
    assert.equal(largeConflict.status, 'conflict');
    assert.equal(largeConflict.records.length, 1);
    assert.equal(largeConflict.records[0].key, 'note:large-a');
    assert.equal((await get(owner, 137)).headCursor, 137);

    const checkedNoChange = { ...saveOp([]), p_expected_cursor: 137 };
    const noChange = { status: 'saved', records: [] };
    assert.deepEqual(await call(saveRpc, checkedNoChange, owner), noChange);
    const staleRestore = {
      ...saveOp([change('note:a', 135, { text: 'from a stale backup' })]),
      p_expected_cursor: 136,
    };
    assert.deepEqual(await call(saveRpc, staleRestore, owner), { status: 'conflict', records: [] });
    assert.deepEqual((await get(owner, 137)).records, []);

    const guardedId = randomUUID();
    assert.deepEqual(
      await call(
        batchRpc,
        { ...batchOp(guardedId, 0, false, [change('note:a', 135, null)]), p_expected_cursor: 137 },
        owner,
      ),
      { status: 'pending' },
    );
    const guardedFinal = {
      ...batchOp(guardedId, 1, true, [change('note:untouched', 0, { text: 'from backup' })]),
      p_expected_cursor: 137,
    };
    await call(batchRpc, { ...guardedFinal, p_expected_cursor: 138 }, owner, 400);
    const disjoint = await call(
      saveRpc,
      saveOp([change('note:newer', 0, { text: 'disjoint change' })]),
      owner,
    );
    assert.deepEqual(await call(batchRpc, guardedFinal, owner), { status: 'conflict' });
    assert.deepEqual((await get(owner, 137)).records, disjoint.records);
    assert.deepEqual(await call(saveRpc, checkedNoChange, owner), noChange);
    await call(saveRpc, { ...checkedNoChange, p_expected_cursor: 138 }, owner, 400);
    assert.equal(
      (await response('get_hq_workspace_records', { p_cursor: 0, p_limit: 1 })).ok,
      false,
    );

    for (const [rpc, body] of [
      [importRpc, activate],
      [saveRpc, removal],
      [batchRpc, finish],
    ] as const) {
      await call(rpc, body, other, 403);
      assert.equal((await response(rpc, body)).ok, false);
    }
    assert.deepEqual((await get(other)).records, []);
  },
);
