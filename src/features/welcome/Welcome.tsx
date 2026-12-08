import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { displayNameLimit } from '../../domain/dashboard-greeting';

interface WelcomeName {
  word: string;
  palette?: 'cafe' | 'dusk' | 'orbit' | 'harbor';
  theme?: 'dark';
}

const title = { word: 'Personal' };
const names: readonly WelcomeName[] = [
  { word: 'Valentina', palette: 'cafe' },
  { word: 'Lynne', palette: 'dusk' },
  { word: 'Josh', palette: 'orbit' },
  { word: 'Matias', palette: 'harbor' },
  { word: 'Yash', palette: 'orbit', theme: 'dark' },
];

interface Frame extends WelcomeName {
  letters: number;
  duration: number;
  beat: 'entrance' | 'blink' | 'typing' | 'breath';
}

function erase(name: WelcomeName): Frame[] {
  return Array.from({ length: name.word.length }, (_, index) => ({
    ...name,
    letters: name.word.length - index - 1,
    duration: index === name.word.length - 1 ? 65 : 46,
    beat: 'typing',
  }));
}

const frames: Frame[] = [
  { ...title, letters: title.word.length, duration: 1010, beat: 'entrance' },
  { ...title, letters: title.word.length, duration: 460, beat: 'blink' },
  ...erase(title),
  ...names.flatMap((name): Frame[] => {
    const fullNamePause = name.theme === 'dark' ? 530 : 270;
    return [
      { ...name, letters: 0, duration: 190, beat: 'typing' },
      ...Array.from({ length: name.word.length }, (_, index): Frame => ({
        ...name,
        letters: index + 1,
        duration: index === name.word.length - 1 ? fullNamePause : [68, 54, 79, 61][index % 4],
        beat: 'typing',
      })),
      ...erase(name),
    ];
  }),
  { word: '', letters: 0, duration: 540, beat: 'breath' },
];

function WelcomeWord({ frame }: { frame: Frame }) {
  const ink = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const { letters } = frame;

  useLayoutEffect(() => {
    if (!letters) {
      word.current!.style.setProperty('--welcome-reveal', '0px');
      return;
    }
    const text = ink.current!;
    const wrapper = word.current!;
    const measure = () => {
      const content = text.firstChild;
      if (!content) return;
      const range = document.createRange();
      range.setStart(content, 0);
      range.setEnd(content, letters);
      wrapper.style.setProperty('--welcome-reveal', range.getBoundingClientRect().width + 'px');
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [letters]);

  return (
    <span className="hq-welcome-word" ref={word}>
      <span className="hq-welcome-ink" ref={ink}>
        {frame.word}
      </span>
    </span>
  );
}

export function Welcome({
  motion,
  onFinish,
}: {
  motion: MediaQueryList;
  onFinish: (name: string) => void;
}) {
  const [frame, setFrame] = useState(() => (motion.matches ? frames.length : 0));
  const [name, setName] = useState('');
  const current = frames[frame];
  const palette = current?.palette;
  const workspaceTheme = document.documentElement.dataset.theme;
  const theme = current?.theme ?? workspaceTheme;

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(
      () => setFrame(motion.matches ? frames.length : frame + 1),
      motion.matches ? 0 : current.duration,
    );
    return () => window.clearTimeout(timer);
  }, [current, frame, motion]);

  useEffect(() => {
    const reduceMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setFrame(frames.length);
    };
    motion.addEventListener('change', reduceMotion);
    return () => motion.removeEventListener('change', reduceMotion);
  }, [motion]);

  return (
    <>
      <h2 id="hq-welcome-title" className="visually-hidden" tabIndex={-1}>
        Welcome to Personal HQ
      </h2>
      {names.map(({ word, palette: color, theme: override }) => (
        <div
          key={word}
          className="hq-welcome-wash"
          data-palette={color}
          data-theme={override ?? workspaceTheme}
          data-active={current?.word === word ? '' : undefined}
          aria-hidden="true"
        />
      ))}
      <form
        className="hq-welcome-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!current) onFinish(name);
        }}
      >
        <div className="hq-welcome-wordmark" data-beat={current?.beat}>
          <span className="hq-welcome-sizer" aria-hidden="true">
            Valentina
          </span>
          {current ? (
            <span
              className="hq-welcome-typing"
              data-palette={palette}
              data-theme={theme}
              aria-hidden="true"
            >
              {current.word && <WelcomeWord key={current.word} frame={current} />}
            </span>
          ) : (
            <div className="hq-welcome-entry">
              <input
                type="text"
                aria-label="Your name (optional)"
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
          <span
            className="hq-welcome-hq"
            data-palette={palette}
            data-theme={theme}
            aria-hidden="true"
          >
            HQ
          </span>
        </div>
        <div className="hq-welcome-actions">
          {!current && (
            <>
              <button type="button" className="hq-welcome-skip" onClick={() => onFinish('')}>
                Skip
              </button>
              <button type="submit" className="hq-welcome-continue">
                Continue
              </button>
            </>
          )}
        </div>
      </form>
    </>
  );
}
