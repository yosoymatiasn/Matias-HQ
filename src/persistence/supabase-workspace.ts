export interface SupabaseWorkspaceSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface CloudWorkspace {
  workspaceId: string;
  schemaVersion: number;
  revision: number;
  snapshot: string | null;
  updatedAt: string | null;
}

export interface WorkspaceSave {
  workspaceId: string;
  schemaVersion: number;
  expectedRevision: number;
  operationId: string;
  snapshot: string;
}

const workspaceSnapshotByteLimit = 5_000_000;

export const workspaceSnapshotLimitMessage =
  'This workspace exceeds the 5 MB sync limit. Export a backup, then remove some content or restore a smaller backup.';

export function workspaceSnapshotExceedsLimit(snapshot: string): boolean {
  return new TextEncoder().encode(snapshot).byteLength > workspaceSnapshotByteLimit;
}

export interface WorkspaceSaveResult {
  status: 'saved' | 'conflict';
  revision: number;
}

export class SupabaseWorkspaceError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HQ sync request failed (HTTP ${status}).`);
    this.status = status;
  }
}

function sessionFrom(value: unknown): SupabaseWorkspaceSession {
  const data = value as {
    access_token?: unknown;
    refresh_token?: unknown;
    expires_at?: unknown;
    expires_in?: unknown;
    user?: { id?: unknown };
  } | null;
  if (
    typeof data?.access_token !== 'string' ||
    typeof data.refresh_token !== 'string' ||
    typeof data.expires_in !== 'number' ||
    typeof data.user?.id !== 'string'
  ) {
    throw new Error('Invalid Supabase sign-in response.');
  }
  return {
    userId: data.user.id,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt:
      typeof data.expires_at === 'number'
        ? data.expires_at
        : Math.floor(Date.now() / 1000) + data.expires_in,
  };
}

export function workspaceFrom(value: unknown): CloudWorkspace {
  const workspace = value as CloudWorkspace | null;
  if (
    typeof workspace?.workspaceId !== 'string' ||
    !Number.isSafeInteger(workspace.schemaVersion) ||
    !Number.isSafeInteger(workspace.revision) ||
    workspace.revision < 0 ||
    (workspace.snapshot !== null && typeof workspace.snapshot !== 'string') ||
    (workspace.updatedAt !== null && typeof workspace.updatedAt !== 'string')
  ) {
    throw new Error('Invalid HQ workspace response.');
  }
  return workspace;
}

export function saveResultFrom(value: unknown): WorkspaceSaveResult {
  const result = value as WorkspaceSaveResult | null;
  if (
    (result?.status !== 'saved' && result?.status !== 'conflict') ||
    !Number.isSafeInteger(result.revision) ||
    result.revision < 0
  ) {
    throw new Error('Invalid HQ save response.');
  }
  return result;
}

// Account state and retry queues belong to the opt-in sync controller.
export function createSupabaseWorkspaceClient(projectUrl: string, publishableKey: string) {
  const url = new URL(projectUrl);
  const local =
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password) {
    throw new Error('HQ sync needs a secure Supabase project URL.');
  }
  if (!publishableKey.startsWith('sb_publishable_')) {
    throw new Error('HQ sync needs a Supabase publishable key.');
  }

  async function request(path: string, body: object, token?: string, method = 'POST') {
    const headers = new Headers({ apikey: publishableKey, 'Content-Type': 'application/json' });
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(new URL(path, url.origin), {
        method,
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) throw new SupabaseWorkspaceError(response.status);
      return response;
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    async setPassword(accessToken: string, password: string) {
      await request('/auth/v1/user', { password }, accessToken, 'PUT');
    },
    async signInWithPassword(email: string, password: string) {
      const response = await request('/auth/v1/token?grant_type=password', { email, password });
      return sessionFrom(await response.json());
    },
    async requestEmailCode(email: string) {
      await request('/auth/v1/otp', { email, create_user: false });
    },
    async requestEmailLink(email: string, redirect: string, challenge: string) {
      await request('/auth/v1/otp?' + new URLSearchParams({ redirect_to: redirect }), {
        email,
        create_user: false,
        code_challenge: challenge,
        code_challenge_method: 's256',
      });
    },
    async exchangeEmailLink(code: string, verifier: string) {
      const response = await request('/auth/v1/token?grant_type=pkce', {
        auth_code: code,
        code_verifier: verifier,
      });
      return sessionFrom(await response.json());
    },
    async verifyEmailCode(email: string, code: string) {
      const response = await request('/auth/v1/verify', { email, token: code, type: 'email' });
      return sessionFrom(await response.json());
    },
    async refreshSession(refreshToken: string) {
      const response = await request('/auth/v1/token?grant_type=refresh_token', {
        refresh_token: refreshToken,
      });
      return sessionFrom(await response.json());
    },
    async signOut(accessToken: string) {
      await request('/auth/v1/logout?scope=local', {}, accessToken);
    },
    async read(accessToken: string, knownRevision?: number) {
      const response = await request(
        '/rest/v1/rpc/get_hq_workspace',
        { p_known_revision: knownRevision },
        accessToken,
      );
      return workspaceFrom(await response.json());
    },
    async save(accessToken: string, write: WorkspaceSave) {
      const response = await request(
        '/rest/v1/rpc/save_hq_workspace',
        {
          p_workspace_id: write.workspaceId,
          p_operation_id: write.operationId,
          p_expected_revision: write.expectedRevision,
          p_schema_version: write.schemaVersion,
          p_snapshot: write.snapshot,
        },
        accessToken,
      );
      return saveResultFrom(await response.json());
    },
  };
}
