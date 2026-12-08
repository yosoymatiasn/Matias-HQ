import { useLayoutEffect, useRef } from 'react';
import { helpTopics } from '../../domain/help-routes';
import type { HelpTopic } from '../../domain/help-routes';
import type { HqBridge } from '../../state/contracts';

export type HelpServices = Pick<HqBridge, 'exportBackup' | 'importBackup'>;

export function GettingStartedSteps() {
  return (
    <ol className="hq-help-steps">
      <li>
        On Dashboard, choose <strong>Add task</strong> in <strong>Today’s Focus</strong>.
      </li>
      <li>Write down one thing you want to do, then save it and check it off when it’s done.</li>
      <li>
        Open <strong>History</strong> and look under <strong>Completed</strong> for the task.
      </li>
    </ol>
  );
}

function BackupGuide({ bridge }: { bridge: HelpServices }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <p>This beta saves your workspace in the browser you’re using.</p>
      <p>
        Export a backup before changing browsers or devices. Restore that file in the other browser
        to bring over your tasks, cards, and history. Restoring replaces the workspace you have
        open.
      </p>
      <div className="hq-help-backups">
        <button type="button" className="primary" onClick={() => bridge.exportBackup()}>
          Export backup
        </button>
        <button type="button" className="text-button" onClick={() => file.current?.click()}>
          Restore backup
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json"
          hidden
          onChange={(event) => void bridge.importBackup(event.currentTarget)}
        />
      </div>
    </>
  );
}

function HelpTopicContent({ bridge, topic }: { bridge: HelpServices; topic: HelpTopic }) {
  switch (topic) {
    case 'getting-started':
      return (
        <>
          <p>Start by adding one task you want to finish today.</p>
          <GettingStartedSteps />
          <a className="hq-help-text-link" href="#home">
            Go to Dashboard
          </a>
        </>
      );
    case 'focus-history':
      return (
        <>
          <p>Use Today’s Focus to choose a few tasks you want to work on now.</p>
          <ul>
            <li>
              Choose <strong>Add task</strong> to pick an existing task or make a new one.
            </li>
            <li>Check off a task in Focus to complete it in its original list too.</li>
            <li>
              Open <strong>History</strong>, choose a date, and expand <strong>Completed</strong> to
              review what you finished that day.
            </li>
          </ul>
        </>
      );
    case 'areas-cards':
      return (
        <>
          <p>Give a part of your life, such as Home or Work, an Area of its own.</p>
          <ul>
            <li>
              In the sidebar, choose <strong>Add area</strong> beside <strong>Areas</strong>.
            </li>
            <li>
              Open your Area and choose <strong>Add card</strong> to add a task list, note, or
              collection of links.
            </li>
            <li>
              Choose <strong>Routine</strong> when adding a card to make a checklist for things you
              do regularly.
            </li>
            <li>
              Use the card’s options menu to change its settings or move it to a different board.
            </li>
          </ul>
        </>
      );
    case 'backups':
      return <BackupGuide bridge={bridge} />;
    case 'music':
      return (
        <>
          <p>
            Open <strong>Music</strong> and play <strong>Quiet Keys</strong> or{' '}
            <strong>Slow Current</strong>. You can pause the track from the music dock while you
            work.
          </p>
          <p>
            Spotify users can open the background playlist in Spotify. If you have your own Spotify
            developer app, open <strong>Advanced Spotify setup</strong> for the in-app player.
          </p>
        </>
      );
  }
}

export function HelpPage({ bridge, topic }: { bridge: HelpServices; topic: HelpTopic }) {
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [topic]);

  return (
    <div className="hq-help-center">
      <nav aria-label="Help topics" className="hq-help-topics">
        <ul>
          {Object.entries(helpTopics).map(([slug, label]) => (
            <li key={slug}>
              <a href={`#help/${slug}`} aria-current={slug === topic ? 'page' : undefined}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <article className="hq-help-article" aria-labelledby="hq-help-article-title">
        <h2 ref={title} id="hq-help-article-title" tabIndex={-1}>
          {helpTopics[topic]}
        </h2>
        <HelpTopicContent bridge={bridge} topic={topic} />
      </article>
    </div>
  );
}
