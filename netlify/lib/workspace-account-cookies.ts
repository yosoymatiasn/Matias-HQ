import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface WorkspaceAccountSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

const sessionIdPattern = /^[A-Za-z0-9_-]{22}$/;
const sealedValuePattern = /^[A-Za-z0-9_-]{39,3800}$/;
const cookieLifetime = 400 * 24 * 60 * 60;

export function workspaceAccountOrigin(value: string | URL): URL {
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
    url.username ||
    url.password
  ) {
    throw new Error('Workspace accounts require HTTPS.');
  }
  return url;
}

export function workspaceAccountKey(value: string): Buffer {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error('Invalid workspace account session key.');
  const key = Buffer.from(value, 'base64url');
  if (key.length !== 32 || key.toString('base64url') !== value)
    throw new Error('Invalid workspace account session key.');
  return key;
}

export function isWorkspaceAccountSession(value: unknown): value is WorkspaceAccountSession {
  const session = value as Partial<WorkspaceAccountSession> | null;
  return (
    typeof session?.userId === 'string' &&
    typeof session.accessToken === 'string' &&
    session.accessToken.length > 0 &&
    typeof session.refreshToken === 'string' &&
    session.refreshToken.length > 0 &&
    Number.isSafeInteger(session.expiresAt)
  );
}

export function workspaceAccountCookies(request: Request, origin: URL, key: Buffer) {
  const secure = origin.protocol === 'https:';
  const selector = secure ? '__Host-hq-account' : 'hq-account-local';
  const prefix = selector + '-';
  const name = (id: string) => prefix + id;
  const closedName = (id: string) => prefix + 'closed-' + id;
  const scope = '; Path=/; HttpOnly; SameSite=Strict' + (secure ? '; Secure' : '');
  const cookie = (cookieName: string, value: string, maxAge: number) =>
    cookieName + '=' + value + '; Max-Age=' + maxAge + scope;
  const incoming = new Map(
    (request.headers.get('cookie') ?? '').split(';').flatMap((entry) => {
      const separator = entry.indexOf('=');
      return separator < 0
        ? []
        : [[entry.slice(0, separator).trim(), entry.slice(separator + 1).trim()] as const];
    }),
  );
  const id = incoming.get(selector);
  const selected = id && sessionIdPattern.test(id) ? id : undefined;
  const associatedData = (sessionId: string) =>
    Buffer.from('hq-account-v1\n' + origin.origin + '\n' + sessionId);

  function clearPrevious(headers: Headers, keep?: string) {
    for (const cookieName of incoming.keys()) {
      if (!cookieName.startsWith(prefix)) continue;
      const suffix = cookieName.slice(prefix.length);
      const sessionId = /^closed-[A-Za-z0-9_-]{22}$/.test(suffix) ? suffix.slice(7) : suffix;
      if (sessionId !== keep && sessionIdPattern.test(sessionId))
        headers.append('Set-Cookie', cookie(cookieName, '', 0));
    }
  }

  function sealedCookie(sessionId: string, session: WorkspaceAccountSession) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(associatedData(sessionId));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
    const value = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
    if (!sealedValuePattern.test(value))
      throw new Error('Workspace session exceeds cookie capacity.');
    return cookie(name(sessionId), value, cookieLifetime);
  }

  return {
    read(): WorkspaceAccountSession | undefined {
      if (!selected || incoming.has(closedName(selected))) return;
      const value = incoming.get(name(selected));
      if (!value || !sealedValuePattern.test(value)) return;
      try {
        const sealed = Buffer.from(value, 'base64url');
        const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12));
        decipher.setAuthTag(sealed.subarray(12, 28));
        decipher.setAAD(associatedData(selected));
        const decrypted = Buffer.concat([
          decipher.update(sealed.subarray(28)),
          decipher.final(),
        ]).toString('utf8');
        const session: unknown = JSON.parse(decrypted);
        if (isWorkspaceAccountSession(session)) return session;
      } catch {
        return;
      }
    },
    signIn(headers: Headers, session: WorkspaceAccountSession) {
      const sessionId = randomBytes(16).toString('base64url');
      const sealed = sealedCookie(sessionId, session);
      clearPrevious(headers);
      headers.append('Set-Cookie', sealed);
      headers.append('Set-Cookie', cookie(selector, sessionId, cookieLifetime));
    },
    refresh(headers: Headers, session: WorkspaceAccountSession) {
      // Refresh and logout only touch their original session. A late response cannot replace a newer selection.
      if (selected) headers.append('Set-Cookie', sealedCookie(selected, session));
    },
    prune(headers: Headers) {
      clearPrevious(headers, selected);
    },
    invalidate(headers: Headers) {
      if (!selected) return;
      headers.append('Set-Cookie', cookie(name(selected), '', 0));
      // A renewal already in flight can restore the encrypted cookie. It cannot unset this marker.
      headers.append('Set-Cookie', cookie(closedName(selected), '1', cookieLifetime));
    },
  };
}
