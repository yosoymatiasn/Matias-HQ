import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { displayNameLimit } from '../../domain/dashboard-greeting';

const title = 'Personal';
const names = [
  { word: 'Valentina', palette: 'cafe' },
  { word: 'Lynne', palette: 'dusk' },
  { word: 'Josh', palette: 'orbit' },
  { word: 'Matias', palette: 'harbor' },
] as const;
type WelcomePalette = (typeof names)[number]['palette'];

interface Frame {
  word: string;
  palette?: WelcomePalette;
  letters: number;
  duration: number;
  beat: 'entrance' | 'blink' | 'typing' | 'breath';
}

function erase(word: string, palette?: WelcomePalette): Frame[] {
  return Array.from({ length: word.length }, (_, index) => ({
    word,
    palette,
    letters: word.length - index - 1,
    duration: index === word.length - 1 ? 65 : 46,
    beat: 'typing',
  }));
}

const frames: Frame[] = [
  { word: title, letters: title.length, duration: 1010, beat: 'entrance' },
  { word: title, letters: title.length, duration: 460, beat: 'blink' },
  ...erase(title),
  ...names.flatMap(({ word, palette }): Frame[] => [
    { word, palette, letters: 0, duration: 190, beat: 'typing' },
    ...Array.from({ length: word.length }, (_, index): Frame => ({
      word,
      palette,
      letters: index + 1,
      duration: index === word.length - 1 ? 270 : [68, 54, 79, 61][index % 4],
      beat: 'typing',
    })),
    ...erase(word, palette),
  ]),
  { word: '', letters: 0, duration: 450, beat: 'breath' },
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
  const theme = document.documentElement.dataset.theme;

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
      {names.map(({ palette: color }) => (
        <div
          key={color}
          className="hq-welcome-wash"
          data-palette={color}
          data-theme={theme}
          data-active={palette === color ? '' : undefined}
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
