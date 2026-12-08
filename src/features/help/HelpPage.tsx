import { useLayoutEffect, useRef, useState } from 'react';
import { helpTopics } from '../../domain/help-routes';
import type { HelpTopic } from '../../domain/help-routes';
import type { HqBridge } from '../../state/contracts';
import { CardReference, ExampleWorkflows, PlacesAndPeople } from './HelpGuides';
import { HelpExample } from './HelpExample';

export type HelpServices = Pick<HqBridge, 'exportBackup' | 'importBackup'>;

export function GettingStartedSteps() {
  return (
    <ol className="hq-help-steps">
      <li>
        On Dashboard, choose <strong>Add task</strong> in <strong>Today’s Focus</strong>.
      </li>
      <li>Write down one thing you want to do, then save it and check it off when it’s done.</li>
      <li>
        Open <strong>History</strong> from the clock-arrow button at the top and look under{' '}
        <strong>Completed</strong> for the task.
      </li>
    </ol>
  );
}

function BackupGuide({ bridge }: { bridge: HelpServices }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <p>
        This beta saves your workspace in the browser you’re using. Other browsers and devices have
        their own workspace. On iPhone, the Home Screen app has its own workspace too. Open or
        reload HQ with an internet connection.
      </p>
      <p>
        Export a backup before changing browsers or devices. Restore that file in the other browser
        to bring over your tasks, cards, and history. Restoring replaces the workspace you have
        open.
      </p>
      <p>
        These controls are also in <strong>Profile and preferences → Workspace</strong>. Keep the
        downloaded JSON somewhere you can find it after changing devices. It includes stored photo
        previews, so keep separate copies of original photos and any linked files.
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

function FeedbackGuide() {
  const notes = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState('');
  const copy = async () => {
    const field = notes.current;
    if (!field) return;
    try {
      await navigator.clipboard.writeText(field.value);
      setMessage('Copied. Paste your notes into a reply to the person who invited you.');
    } catch {
      field.focus();
      field.select();
      setMessage('Your notes are selected. Use your browser’s Copy action.');
    }
  };
  return (
    <>
      <p>
        Reply to the person who shared the beta link with you. Tell them what you tried, where you
        got stuck, and what device or browser you used.
      </p>
      <div className="hq-feedback-notes">
        <label>
          Feedback notes
          <textarea
            ref={notes}
            rows={7}
            defaultValue={'What I tried:\n\nWhat happened:\n\nDevice and browser:\n'}
            onChange={() => setMessage('')}
          />
        </label>
        <button type="button" className="primary" onClick={() => void copy()}>
          Copy feedback
        </button>
        <p role="status">{message}</p>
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
          <HelpExample name="dashboard" />
          <section>
            <h3>Where things go</h3>
            <ul>
              <li>
                <strong>Dashboard</strong> is for today’s priorities. Use Focus for a short list and
                Coming up for dated tasks.
              </li>
              <li>
                <strong>Areas</strong> are for ongoing parts of life, such as Home, Work, or Study.
                Cards inside them hold your lists, notes, and other information.
              </li>
              <li>
                <strong>Pinboard</strong> is a board for things you want to keep handy. Try a
                reading list, a set of favorite links, or a small project.
              </li>
            </ul>
          </section>
          <section>
            <h3>What would you like to do?</h3>
            <ul>
              <li>
                <a href="#help/card-reference">Choose a card for what you’re organizing</a>
              </li>
              <li>
                <a href="#help/workflows">Try a complete example setup</a>
              </li>
              <li>
                <a href="#help/backups">Keep a backup or move to another device</a>
              </li>
            </ul>
          </section>
        </>
      );
    case 'focus-history':
      return (
        <>
          <section>
            <h3>Pick your priorities</h3>
            <p>
              Choose <strong>Add task</strong> in Today’s Focus to pick an existing task or create
              one. Check it off in Focus and its source list updates too. Use{' '}
              <strong>Unfinished priorities</strong> to bring an unfinished item from the past week
              into today.
            </p>
            <p>
              To plan ahead, open <strong>History</strong>, choose a future day, and use{' '}
              <strong>Plan your focus</strong> to set an intention and pick eligible tasks. The plan
              appears in Today’s Focus when that day arrives.
            </p>
          </section>
          <section>
            <h3>Schedule what’s coming</h3>
            <p>
              Open a task’s <strong>Schedule</strong> to set a date or repeat by day, weekday, or
              month. Dashboard’s <strong>Coming up</strong> collects dated items. Use a custom{' '}
              <strong>Upcoming</strong> card to look at specific lists.
            </p>
          </section>
          <section>
            <h3>Review your day or week</h3>
            <p>
              Open <strong>History</strong> from the top bar. Pick a date and expand{' '}
              <strong>Completed</strong> to see checkoffs. Star a completed item to keep it in{' '}
              <strong>Highlights</strong>, or write something directly in{' '}
              <strong>Daily note</strong>.
            </p>
            <p>
              Use <strong>Check-ins</strong> to edit a past answer or note. Switch to{' '}
              <strong>Week</strong> for a broader view and select an entry to open its day.
            </p>
          </section>
        </>
      );
    case 'areas-cards':
      return (
        <>
          <p>Give a part of your life, such as Home or Work, an Area of its own.</p>
          <section>
            <h3>Make room for a project</h3>
            <ol>
              <li>
                On a phone, open <strong>Menu</strong> in the lower left and tap{' '}
                <strong>Add area</strong> beside <strong>Areas</strong>. On desktop, use the{' '}
                <strong>+</strong> in the same row. Enter a unique name and choose{' '}
                <strong>Create area</strong>. Capitalization and extra spaces still count as the
                same name.
              </li>
              <li>
                The Area starts with a routine, checklist, links, and note. Try{' '}
                <strong>Next actions</strong> first, or use <strong>Add card</strong> to choose{' '}
                <a href="#help/card-reference">another card type</a>.
              </li>
              <li>
                For the first tab, open <strong>Portal details</strong> from the three dots beside
                the Area name, then choose <strong>Add tab…</strong>. Use <strong>Add tab</strong>{' '}
                beside the tabs to add more.
              </li>
            </ol>
          </section>
          <p>
            Use the three-dot <strong>Manage Areas</strong> button beside <strong>Areas</strong> in
            the sidebar to group or reorder Areas.
          </p>
          <HelpExample name="area" />
          <section>
            <h3>Arrange and find your cards</h3>
            <ul>
              <li>
                Open <strong>Card settings</strong> and choose <strong>Pin to Dashboard</strong>{' '}
                when available to show the same card there. Use <strong>Move to</strong> to change
                the card’s home.
              </li>
              <li>
                Drag a card by its top edge to reorder it. On touch, hold the top edge briefly
                first. Use <strong>Card settings</strong> for width and view options.
              </li>
              <li>
                Open <strong>Search</strong> from the top bar, then choose <strong>All HQ</strong>{' '}
                to find something across boards.
              </li>
            </ul>
          </section>
        </>
      );
    case 'card-reference':
      return <CardReference />;
    case 'workflows':
      return <ExampleWorkflows />;
    case 'places-people':
      return <PlacesAndPeople />;
    case 'feedback':
      return <FeedbackGuide />;
    case 'backups':
      return <BackupGuide bridge={bridge} />;
    case 'music':
      return (
        <>
          <p>
            Open <strong>Music</strong> to play Quiet Keys, Slow Current, or Coffee House Bump while
            you work. Playback keeps going as you move around HQ. Pause or resume from the music
            dock. On devices that control volume directly, use your device’s volume buttons.
          </p>
          <section>
            <h3>Spotify</h3>
            <p>
              If you have a Spotify developer app, open <strong>Music</strong> from the dock and
              expand <strong>Advanced Spotify setup</strong>. Register the displayed redirect URI in
              your Spotify app, enter your <strong>Spotify Client ID</strong>, and choose{' '}
              <strong>Connect Spotify</strong>. A Spotify link attached to a task opens in Spotify
              when the in-app player is disconnected.
            </p>
            <p>
              Once connected, open <strong>Music settings</strong> from the dock. Under{' '}
              <strong>Spotify playlists</strong>, choose Jazz for Study, Peaceful Piano, or Deep
              Focus and select <strong>Play playlist</strong>. Choose{' '}
              <strong>Custom playlist</strong> to enter your own link.
            </p>
          </section>
          <section>
            <h3>Track credits</h3>
            <p>
              Quiet Keys and Slow Current are original synthesized loops made for HQ. Coffee House
              Bump is by OatCog, released under{' '}
              <a
                href="https://creativecommons.org/publicdomain/zero/1.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC0
              </a>
              .{' '}
              <a
                href="https://opengameart.org/content/coffee-house-bump"
                target="_blank"
                rel="noreferrer"
              >
                View the original track
              </a>
              .
            </p>
          </section>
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
      <label className="hq-help-topic-picker">
        Help topic
        <select
          value={topic}
          onChange={(event) => (location.hash = 'help/' + event.currentTarget.value)}
        >
          {Object.entries(helpTopics).map(([slug, label]) => (
            <option key={slug} value={slug}>
              {label}
            </option>
          ))}
        </select>
      </label>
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
