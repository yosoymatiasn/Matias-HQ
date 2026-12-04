import { useEffect, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import type {
  WorkspaceSyncSession,
  WorkspaceSyncStatus,
} from '../../persistence/workspace-sync-session';

export type WorkspaceConnectChoice = 'upload' | 'open' | 'resume' | 'reauthorize';

export interface WorkspaceSyncActions {
  requestSignIn(email: string): Promise<void>;
  verify(email: string, code: string): Promise<WorkspaceConnectChoice>;
  connect(): Promise<void>;
  refresh(): Promise<void>;
  openLatest(): Promise<void>;
  exportCurrent(): void;
  exportRecovered(): void;
  signOut(): Promise<void>;
  close(): void;
}

const emptyStatus = () => 'local' as const;
const noSubscription = () => () => {};

const statusText: Record<WorkspaceSyncStatus | 'local', string> = {
  local: 'Local only',
  synced: 'Synced',
  saving: 'Saving on this device…',
  pending: 'Saved on this device. Waiting to sync.',
  offline: 'Connection unavailable. Saved edits stay on this device.',
  conflict: 'Review both versions',
  'sign-in': 'Sign in to resume sync',
  'storage-error': 'Could not save on this device. Export a backup to keep your edits.',
  invalid: 'Sync paused. This workspace or save could not be verified.',
};

const choices: Record<Exclude<WorkspaceConnectChoice, 'reauthorize'>, string> = {
  upload: 'Upload this workspace',
  open: 'Open synced workspace',
  resume: 'Resume saved edits',
};

export function WorkspaceSyncDialog({
  actions,
  host,
  session,
  linkSignIn,
  initialChoice,
  initialMessage,
}: {
  actions: WorkspaceSyncActions;
  host: HTMLDialogElement;
  session: WorkspaceSyncSession | undefined;
  linkSignIn: boolean;
  initialChoice?: Exclude<WorkspaceConnectChoice, 'reauthorize'>;
  initialMessage: string;
}) {
  const status = useSyncExternalStore(
    session?.subscribe ?? noSubscription,
    session?.status ?? emptyStatus,
  );
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [choice, setChoice] = useState(initialChoice);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialMessage);
  const signInLabel = linkSignIn ? 'sign-in link' : 'sign-in code';
  useEffect(() => {
    if (!busy) return;
    const preventCancel = (event: Event) => event.preventDefault();
    host.addEventListener('cancel', preventCancel);
    return () => host.removeEventListener('cancel', preventCancel);
  }, [busy, host]);

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(
        error instanceof Error && error.message.startsWith('HQ sync request failed')
          ? fallback
          : error instanceof Error
            ? error.message
            : fallback,
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) {
      void run(
        async () => {
          await actions.requestSignIn(email.trim());
          setSent(true);
        },
        'Could not send a ' + signInLabel + '. Check the email address and try again.',
      );
    } else {
      void run(async () => {
        const selection = await actions.verify(email.trim(), code.trim());
        if (selection !== 'reauthorize') setChoice(selection);
        else {
          setSent(false);
          setCode('');
        }
      }, 'Could not verify the code or open this account’s workspace.');
    }
  }

  return (
    <>
      <h2 id="workspace-sync-title">Workspace sync</h2>
      <p role="status" data-workspace-sync-status>
        {statusText[status]}
      </p>
      {session && status !== 'sign-in' ? (
        <>
          {status === 'conflict' && (
            <p>
              Another device saved first. Export this device’s edits or open the synced copy. HQ
              keeps a recovery copy when you switch.
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={actions.exportCurrent}>
              Export this copy
            </button>
            {session.recovered() && (
              <button type="button" onClick={actions.exportRecovered}>
                Export recovered edits
              </button>
            )}
            {status === 'conflict' ? (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => void run(actions.openLatest, 'Could not open the synced copy.')}
              >
                Open latest synced copy
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(actions.refresh, 'Could not sync this workspace.')}
              >
                {status === 'storage-error' ? 'Retry saving' : 'Sync now'}
              </button>
            )}
            <button
              type="button"
              disabled={busy || status === 'saving'}
              onClick={() => void run(actions.signOut, 'Could not sign out safely.')}
            >
              Sign out
            </button>
          </div>
        </>
      ) : choice ? (
        <>
          <p>
            {choice === 'upload'
              ? 'This uploads your HQ workspace, including notes, saved references, settings, and photo previews, to your private account.'
              : choice === 'resume'
                ? 'This resumes the version with pending edits saved in this browser.'
                : 'This opens the workspace saved to your private account. You can export this browser’s local copy first.'}
          </p>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={actions.exportCurrent}>
              Export this copy
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(actions.connect, 'Could not connect this browser. Try again.')
              }
            >
              {choices[choice]}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>Use a browser you trust. It keeps a saved workspace and sign-in session for sync.</p>
          {sent && linkSignIn ? (
            <>
              <p role="status">
                Open the latest sign-in link from your email in this same browser.
              </p>
              <button type="button" onClick={() => setSent(false)}>
                Request another link
              </button>
            </>
          ) : (
            <form key={sent ? 'code' : 'email'} onSubmit={submit}>
              {!sent ? (
                <label>
                  Email{' '}
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              ) : (
                <label>
                  Sign-in code{' '}
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
              )}
              <div className="dialog-actions">
                {sent && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSent(false);
                      setCode('');
                    }}
                  >
                    Change email
                  </button>
                )}
                <button type="submit" className="primary" disabled={busy}>
                  {sent ? 'Verify code' : linkSignIn ? 'Send sign-in link' : 'Send code'}
                </button>
              </div>
            </form>
          )}
          {session && (
            <div className="dialog-actions">
              <button type="button" disabled={busy} onClick={actions.exportCurrent}>
                Export this copy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(actions.signOut, 'Could not sign out safely.')}
              >
                Sign out
              </button>
            </div>
          )}
        </>
      )}
      {message && (
        <p className="quiet-message" role="alert">
          {message}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" disabled={busy} onClick={actions.close}>
          Close
        </button>
      </div>
    </>
  );
}
