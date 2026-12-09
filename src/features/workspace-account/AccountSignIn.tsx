import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

type SignInAction = 'request' | 'verify' | 'resend';

export function AccountSignIn({
  requestCode,
  verifyCode,
}: {
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<SignInAction>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const focusField = useRef(false);

  useLayoutEffect(() => {
    if (focusField.current) {
      focusField.current = false;
      field.current?.focus();
    }
  }, [sentTo]);

  async function sendCode(address: string, resending = false) {
    if (busy) return;
    setBusy(resending ? 'resend' : 'request');
    setError('');
    setStatus('');
    try {
      await requestCode(address);
      if (resending) {
        setStatus('Check your inbox for a new sign-in code.');
      } else {
        focusField.current = true;
        setSentTo(address);
      }
      setCode('');
    } catch {
      setError('We couldn’t request a code right now. Try again in a moment.');
    } finally {
      setBusy(undefined);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!sentTo) {
      await sendCode(email.trim());
      return;
    }
    setBusy('verify');
    setError('');
    setStatus('');
    try {
      await verifyCode(sentTo, code);
    } catch {
      setError('We couldn’t sign you in. Check the code or request a new one.');
      setBusy(undefined);
    }
  }

  function changeEmail() {
    focusField.current = true;
    setSentTo('');
    setCode('');
    setError('');
    setStatus('');
  }

  return (
    <section className="account-sign-in" aria-labelledby="account-sign-in-title">
      <div className="account-sign-in-panel">
        <header className="account-sign-in-header">
          <h1 id="account-sign-in-title">Sign in to Personal HQ</h1>
          {sentTo && (
            <p id="account-sign-in-instructions">
              If <strong>{sentTo}</strong> has an HQ account, you’ll receive a 6-digit sign-in code.
            </p>
          )}
        </header>
        <form className="account-sign-in-form" onSubmit={submit}>
          {sentTo ? (
            <label key="code" className="account-sign-in-field">
              Sign-in code
              <input
                ref={field}
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                title="Enter the 6-digit sign-in code"
                readOnly={Boolean(busy)}
                required
                value={code}
                aria-describedby="account-sign-in-instructions"
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </label>
          ) : (
            <label key="email" className="account-sign-in-field">
              Email
              <input
                ref={field}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                readOnly={Boolean(busy)}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}
          {error && (
            <p className="account-sign-in-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary" disabled={Boolean(busy)}>
            {sentTo
              ? busy === 'verify'
                ? 'Signing in…'
                : 'Sign in'
              : busy === 'request'
                ? 'Requesting code…'
                : 'Send sign-in code'}
          </button>
          {sentTo && (
            <div className="account-sign-in-actions">
              <button
                className="text-button"
                type="button"
                disabled={Boolean(busy)}
                onClick={changeEmail}
              >
                Change email
              </button>
              <button
                className="text-button"
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void sendCode(sentTo, true)}
              >
                {busy === 'resend' ? 'Requesting code…' : 'Resend code'}
              </button>
            </div>
          )}
          {status && (
            <p className="account-sign-in-status" role="status">
              {status}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
