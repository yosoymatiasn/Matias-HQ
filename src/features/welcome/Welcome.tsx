import { useEffect, useState } from 'react';
import { displayNameLimit } from '../../domain/dashboard-greeting';

const names = ['Valentina', 'Lynne', 'Josh', 'Matias'];
const animationFrames = ['Personal', ...names].flatMap((name, index) => {
  const typing = Array.from({ length: index ? name.length - 1 : 0 }, (_, step) => ({
    text: name.slice(0, step + 1),
    duration: 48,
  }));
  const erasing = Array.from({ length: name.length }, (_, step) => ({
    text: name.slice(0, name.length - step - 1),
    duration: 27,
  }));
  return [...typing, { text: name, duration: index ? 260 : 560 }, ...erasing];
});

export function Welcome({
  motion,
  onFinish,
}: {
  motion: MediaQueryList;
  onFinish: (name: string) => void;
}) {
  const [frame, setFrame] = useState(() => (motion.matches ? animationFrames.length : 0));
  const [name, setName] = useState('');
  const current = animationFrames[frame];

  useEffect(() => {
    if (!current) return;
    if (motion.matches) {
      const timer = window.setTimeout(() => setFrame(animationFrames.length), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setFrame(frame + 1), current.duration);
    const reduceMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setFrame(animationFrames.length);
    };
    motion.addEventListener('change', reduceMotion);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener('change', reduceMotion);
    };
  }, [current, frame, motion]);

  return (
    <>
      <h2 id="hq-welcome-title" className="visually-hidden" tabIndex={-1}>
        Welcome to Personal HQ
      </h2>
      <form
        className="hq-welcome-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!current) onFinish(name);
        }}
      >
        <div className="hq-welcome-wordmark">
          <span className="hq-welcome-sizer" aria-hidden="true">
            Valentina
          </span>
          {current ? (
            <span className="hq-welcome-typing" aria-hidden="true">
              {current.text}
            </span>
          ) : (
            <div className="hq-welcome-entry">
              <input
                id="hq-welcome-name"
                type="text"
                autoComplete="given-name"
                autoCapitalize="words"
                spellCheck={false}
                maxLength={displayNameLimit}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
              {!name && <span className="hq-welcome-caret" aria-hidden="true" />}
            </div>
          )}
          <span className="hq-welcome-hq" aria-hidden="true">
            HQ
          </span>
        </div>
        <div className="hq-welcome-actions">
          {!current && (
            <>
              <label htmlFor="hq-welcome-name">Your name (optional)</label>
              <div className="hq-welcome-buttons">
                <button type="button" className="hq-welcome-skip" onClick={() => onFinish('')}>
                  Skip
                </button>
                <button type="submit" className="primary">
                  Continue
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </>
  );
}
