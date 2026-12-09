import { saveResultFrom, SupabaseWorkspaceError, workspaceFrom } from './supabase-workspace';
import type { WorkspaceSave } from './supabase-workspace';
import type { ManagedWorkspaceSession } from './workspace-sync-store';

async function request(action: string, fields: object = {}): Promise<unknown> {
  const response = await fetch('/api/workspace-account', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new SupabaseWorkspaceError(response.status);
  return response.json();
}

function sessionFrom(value: unknown): ManagedWorkspaceSession {
  const result = value as { userId?: unknown } | null;
  if (typeof result?.userId !== 'string' || !result.userId)
    throw new Error('Invalid HQ account response.');
  return { userId: result.userId, kind: 'account' };
}

export const workspaceAccountClient = {
  async requestCode(email: string) {
    await request('request-code', { email });
  },
  async verifyCode(email: string, code: string) {
    return sessionFrom(await request('verify-code', { email, code }));
  },
  async session() {
    return sessionFrom(await request('session'));
  },
  async open(ownerId: string) {
    return workspaceFrom(await request('open', { ownerId }));
  },
  async read(ownerId: string, knownRevision?: number) {
    return workspaceFrom(await request('read', { ownerId, knownRevision }));
  },
  async save(ownerId: string, write: WorkspaceSave) {
    return saveResultFrom(await request('save', { ownerId, write }));
  },
  async signOut(ownerId: string) {
    await request('sign-out', { ownerId });
  },
};
