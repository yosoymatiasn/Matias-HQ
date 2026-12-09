import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import type {
  WorkspaceSyncSession,
  WorkspaceSyncStatus,
} from '../../persistence/workspace-sync-session';
import type { SavedWorkspaceEdit } from '../../persistence/workspace-record-store';
import { workspaceSnapshotLimitMessage } from '../../persistence/supabase-workspace';

export type WorkspaceConnectChoice = 'upload' | 'open' | 'resume' | 'reauthorize';

interface WorkspaceSyncSetup {
  setPassword(password: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<WorkspaceConnectChoice>;
  requestSignIn(email: string): Promise<void>;
  verify(email: string, code: string): Promise<WorkspaceConnectChoice>;
  connect(): Promise<void>;
}

export interface WorkspaceSyncActions {
  refresh(): Promise<void>;
  openLatest(): Promise<void>;
  exportCurrent(): void;
  exportRecovered(): void;
  exportRejected?(): void;
  savedEdits?(): SavedWorkspaceEdit[] | undefined;
  exportSavedEdit?(backup: string): void;
  signOut(): Promise<void>;
  signOutOtherDevices?(): Promise<void>;
  close(): void;
}

const emptyStatus = () => 'local' as const;
const noSubscription = () => () => {};
const noRejectedCopy = () => undefined;

const statusText: Record<WorkspaceSyncStatus | 'local', string> = {
  local: 'Local only',
  synced: 'Synced',
  saving: 'Saving on this device…',
  pending: 'Saved on this device. Waiting to sync.',
  offline: 'Connection unavailable. Saved edits stay on this device.',
  conflict: 'Changes on both devices',
  'sign-in': 'Sign in to resume sync',
  'storage-error': 'Could not save on this device. Export a backup to keep your edits.',
  'upload-rejected':
    'Sync could not upload this copy. Download it, then make a change or restore a backup to try again.',
  invalid: 'Sync paused. This workspace or save could not be verified.',
};

const choices: Record<Exclude<WorkspaceConnectChoice, 'reauthorize'>, string> = {
  upload: 'Upload this workspace',
  open: 'Open synced workspace',
  resume: 'Resume saved edits',
};

export function WorkspaceSyncDialog({
  actions,
  setup,
  host,
  session,
  linkSignIn,
  passwordSignIn,
  initialChoice,
  initialMessage,
}: {
  actions: WorkspaceSyncActions;
  setup?: WorkspaceSyncSetup;
  host: HTMLDialogElement;
  session:
    Pick<WorkspaceSyncSession, 'subscribe' | 'status' | 'rejected' | 'recovered'> | undefined;
  linkSignIn: boolean;
  passwordSignIn: boolean;
  initialChoice?: Exclude<WorkspaceConnectChoice, 'reauthorize'>;
  initialMessage: string;
}) {
  const status = useSyncExternalStore(
    session?.subscribe ?? noSubscription,
    session?.status ?? emptyStatus,
  );
  const rejected = useSyncExternalStore(
    session?.subscribe ?? noSubscription,
    session?.rejected ?? noRejectedCopy,
  );
  const savedEdits = useSyncExternalStore(
    session?.subscribe ?? noSubscription,
    actions.savedEdits ?? noRejectedCopy,
  );
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [settingPassword, setSettingPassword] = useState(false);
  const [useEmailLink, setUseEmailLink] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [sent, setSent] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [openedSyncedCopy, setOpenedSyncedCopy] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const recovered = Boolean(session?.recovered());
  useEffect(() => {
    if (reviewing) reviewHeading.current?.focus();
  }, [reviewing]);
  const [choice, setChoice] = useState(initialChoice);
  const nextStep = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (choice) nextStep.current?.focus();
  }, [choice]);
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
    if (!setup) return;
    if (!sent) {
      void run(
        async () => {
          await setup.requestSignIn(email.trim());
          setSent(true);
        },
        'Could not send a ' + signInLabel + '. Check the email address and try again.',
      );
    } else {
      void run(async () => {
        const selection = await setup.verify(email.trim(), code.trim());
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
      <header className="workspace-sync-header">
        <h2 id="workspace-sync-title">Workspace sync</h2>
        <button type="button" disabled={busy} onClick={actions.close}>
          Close
        </button>
      </header>
      <p
        className="workspace-sync-status"
        role="status"
        data-workspace-sync-status
        data-state={status}
      >
        {status === 'upload-rejected' && rejected?.reason === 'too-large'
          ? workspaceSnapshotLimitMessage
          : statusText[status]}
      </p>
      {rejected && (
        <div className="workspace-sync-actions">
          <button type="button" disabled={busy} onClick={actions.exportRejected}>
            Download rejected copy
          </button>
        </div>
      )}
      {savedEdits?.length ? (
        <details className="workspace-sync-options">
          <summary>Saved edits to review</summary>
          <p>
            HQ keeps syncing. Check the affected note for both versions or download the saved edits
            here.
          </p>
          {savedEdits.map(({ backup, mutation, reason }, index) => (
            <div key={mutation.operationId}>
              {reason === 'too-large' && <p>This edit was too large to upload.</p>}
              {reason === 'rejected' && <p>This edit could not be uploaded.</p>}
              {mutation.replacement && !reason && (
                <p>
                  HQ could not confirm this restore against the synced workspace. You can download
                  the backup or restore it again from the current workspace.
                </p>
              )}
              <button type="button" onClick={() => actions.exportSavedEdit?.(backup)}>
                Download saved edits{savedEdits.length > 1 ? ' ' + (index + 1) : ''}
              </button>
            </div>
          ))}
        </details>
      ) : null}
      {message && (
        <p className="workspace-sync-alert" role="alert">
          {message}
        </p>
      )}
      {setup && session && status !== 'sign-in' && settingPassword ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await setup.setPassword(password);
              setPassword('');
              setSettingPassword(false);
              setPasswordSaved(true);
            }, 'Could not save the password. Try a stronger password or sign in again.');
          }}
        >
          <label>
            New password
            <input
              type="password"
              name="new-password"
              autoComplete="new-password"
              aria-describedby="workspace-sync-password-length"
              minLength={15}
              required
              disabled={busy}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <p id="workspace-sync-password-length">Use at least 15 characters.</p>
          <div className="workspace-sync-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPassword('');
                setMessage('');
                setSettingPassword(false);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </button>
          </div>
        </form>
      ) : session && status !== 'sign-in' ? (
        <>
          {passwordSaved && (
            <p role="status">Password saved. You can use it on your other devices.</p>
          )}
          {status === 'conflict' ? (
            reviewing ? (
              <section className="workspace-sync-review" aria-labelledby="workspace-sync-review">
                <h3 id="workspace-sync-review" ref={reviewHeading} tabIndex={-1}>
                  Choose which copy to open
                </h3>
                <dl>
                  <div>
                    <dt>This device</dt>
                    <dd>Includes your edits that haven’t synced.</dd>
                  </div>
                  <div>
                    <dt>Synced copy</dt>
                    <dd>Includes the changes your other device saved.</dd>
                  </div>
                </dl>
                <p>
                  Open the synced copy to see your other device’s changes. HQ keeps a recovery copy
                  of this device’s edits.
                </p>
                {recovered && (
                  <p>Download the previous recovery copy first if you still need it.</p>
                )}
                <div className="workspace-sync-actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await actions.openLatest();
                        setReviewing(false);
                        setOpenedSyncedCopy(true);
                      }, 'Could not open the synced copy.')
                    }
                  >
                    {busy ? 'Opening…' : 'Open latest synced copy'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setReviewing(false);
                      requestAnimationFrame(() => reviewButton.current?.focus());
                    }}
                  >
                    Keep working here
                  </button>
                </div>
                <details className="workspace-sync-options">
                  <summary>Download a backup</summary>
                  <button type="button" disabled={busy} onClick={actions.exportCurrent}>
                    Download this device’s copy
                  </button>
                  {recovered && (
                    <button type="button" disabled={busy} onClick={actions.exportRecovered}>
                      Download previous recovery copy
                    </button>
                  )}
                </details>
              </section>
            ) : (
              <>
                <p>
                  Your edits are saved on this device. Another device synced changes while you were
                  editing, so HQ paused sync here.
                </p>
                <div className="workspace-sync-actions">
                  <button
                    type="button"
                    className="primary"
                    ref={reviewButton}
                    onClick={() => setReviewing(true)}
                  >
                    Review sync options
                  </button>
                </div>
              </>
            )
          ) : (
            <>
              {openedSyncedCopy && recovered ? (
                <section className="workspace-sync-recovery" aria-label="Your previous edits">
                  <p role="status">
                    Synced copy opened. Your previous edits are saved in a recovery copy.
                  </p>
                  <button type="button" disabled={busy} onClick={actions.exportRecovered}>
                    Download recovery copy
                  </button>
                </section>
              ) : status === 'synced' ? (
                <p>
                  HQ checks for updates while this page is open. Use Sync now to check immediately.
                </p>
              ) : null}
              <div className="workspace-sync-actions">
                {status === 'storage-error' && (
                  <button type="button" disabled={busy} onClick={actions.exportCurrent}>
                    Download backup
                  </button>
                )}
                <button
                  type="button"
                  className={status === 'synced' ? '' : 'primary'}
                  disabled={busy || status === 'saving' || status === 'upload-rejected'}
                  onClick={() => void run(actions.refresh, 'Could not sync this workspace.')}
                >
                  {status === 'storage-error' ? 'Retry saving' : 'Sync now'}
                </button>
              </div>
              <details className="workspace-sync-options">
                <summary>Backups and account</summary>
                {status !== 'storage-error' && (
                  <button type="button" disabled={busy} onClick={actions.exportCurrent}>
                    Download workspace backup
                  </button>
                )}
                {recovered && !openedSyncedCopy && (
                  <button type="button" disabled={busy} onClick={actions.exportRecovered}>
                    Download recovery copy
                  </button>
                )}
                {passwordSignIn && !passwordSaved && (
                  <button type="button" disabled={busy} onClick={() => setSettingPassword(true)}>
                    Set password
                  </button>
                )}
                {actions.signOutOtherDevices && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(actions.signOutOtherDevices!, 'Could not sign out other devices.')
                    }
                  >
                    Sign out other devices
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || status === 'saving'}
                  onClick={() => void run(actions.signOut, 'Could not sign out safely.')}
                >
                  Sign out
                </button>
              </details>
            </>
          )}
        </>
      ) : setup && choice ? (
        <>
          <p ref={nextStep} tabIndex={-1}>
            {choice === 'upload'
              ? 'This uploads your HQ workspace, including notes, saved references, settings, and photo previews, to your private account.'
              : choice === 'resume'
                ? 'This resumes the version with pending edits saved in this browser.'
                : 'This opens the workspace saved to your private account. You can export this browser’s local copy first.'}
          </p>
          <div className="workspace-sync-actions">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void run(setup.connect, 'Could not connect this browser. Try again.')}
            >
              {choices[choice]}
            </button>
          </div>
          <details className="workspace-sync-options">
            <summary>Back up this device first</summary>
            <button type="button" disabled={busy} onClick={actions.exportCurrent}>
              Download this device’s copy
            </button>
          </details>
        </>
      ) : setup ? (
        <>
          <p>Sign in to use your synced workspace on this device.</p>
          {passwordSignIn && !useEmailLink ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  const selection = await setup.signInWithPassword(email.trim(), password);
                  setPassword('');
                  if (selection !== 'reauthorize') setChoice(selection);
                }, 'Could not sign in. Check your email and password and try again.');
              }}
            >
              <label>
                Email{' '}
                <input
                  type="email"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  disabled={busy}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label>
                Password{' '}
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <div className="workspace-sync-actions">
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPassword('');
                  setMessage('');
                  setUseEmailLink(true);
                }}
              >
                Use a sign-in link
              </button>
            </form>
          ) : sent && linkSignIn ? (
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
              <div className="workspace-sync-actions">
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
          {passwordSignIn && useEmailLink && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setMessage('');
                setUseEmailLink(false);
              }}
            >
              Use password instead
            </button>
          )}
          {session && (
            <details className="workspace-sync-options">
              <summary>Backups and account</summary>
              <button type="button" disabled={busy} onClick={actions.exportCurrent}>
                Download workspace backup
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(actions.signOut, 'Could not sign out safely.')}
              >
                Sign out
              </button>
            </details>
          )}
        </>
      ) : null}
    </>
  );
}
