import { routeHref, navigateRoute } from '../../app/navigation';
import { useLayoutEffect, useRef } from 'react';
import { backupsHelpRoute, helpTopics } from '../../domain/help-routes';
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
      <li>
        When HQ shows a list, pick an existing task or choose <strong>New task</strong>. To make a
        task, type it in the form and choose <strong>Create task</strong>.
      </li>
      <li>
        Check the task off when it’s done. Open <strong>History</strong> using the clock icon at the
        top, then expand <strong>Completed</strong> to find the task.
      </li>
    </ol>
  );
}

function BackupGuide({ bridge }: { bridge: HelpServices }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <p>
        The beta saves HQ in the browser you’re using. Another browser or device has its own
        workspace. The iPhone Home Screen app keeps a separate workspace too.
      </p>
      <p>
        <strong>Restoring replaces the workspace you have open.</strong> If you have anything you
        want to keep there, export that workspace first.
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
      <section>
        <h3>Move HQ to another browser or device</h3>
        <ol>
          <li>
            Export a backup from the browser that has your work. Keep the downloaded JSON file.
          </li>
          <li>
            Open HQ where you want to use it, including the Home Screen app if you’ve installed it.
          </li>
          <li>
            Open this page or <strong>Profile and preferences → Workspace</strong>, choose{' '}
            <strong>Restore backup</strong>, and select the file.
          </li>
        </ol>
        <p>Open or reload HQ with an internet connection.</p>
      </section>
      <section>
        <h3>What’s in the file</h3>
        <p>
          Your cards, tasks, History, settings, and saved photo previews are in the backup. Keep
          separate copies of original photos and linked files.
        </p>
      </section>
    </>
  );
}

function HelpTopicContent({ bridge, topic }: { bridge: HelpServices; topic: HelpTopic }) {
  switch (topic) {
    case 'getting-started':
      return (
        <>
          <p>
            Try HQ with something you actually want to get done today, like returning a library
            book.
          </p>
          <GettingStartedSteps />
          <a className="hq-help-text-link" href={routeHref('#home')}>
            Go to Dashboard
          </a>
          <p>
            Your beta workspace is saved in this browser. Read{' '}
            <a href={routeHref(backupsHelpRoute)}>Backups</a> before moving it to another browser or
            phone.
          </p>
          <section>
            <h3>Where things go</h3>
            <ul>
              <li>
                <strong>Dashboard</strong> is where you decide what to do today and see what’s due
                soon.
              </li>
              <li>
                <strong>Areas</strong> give Home, Work, or a project of your own a place for its
                cards. <a href={routeHref('#help/areas-cards')}>Make an Area</a> when you need one.
              </li>
              <li>
                <strong>Pinboard</strong> is handy for things that don’t need an Area, like a
                reading list or links you open a lot.
              </li>
            </ul>
            <p>
              See the <a href={routeHref('#help/card-reference')}>card reference</a> if you’re
              deciding which card to add, or take a look at{' '}
              <a href={routeHref('#help/workflows')}>a few ways to use HQ</a>.
            </p>
          </section>
          <HelpExample name="dashboard" />
        </>
      );
    case 'focus-history':
      return (
        <>
          <section>
            <h3>Pick something for today</h3>
            <p>
              In <strong>Today’s Focus</strong>, <strong>Add task</strong> opens your available
              tasks. Pick one or choose <strong>New task</strong>. If there’s nothing to pick from,
              HQ opens the new-task form right away. A task you create there goes into Dashboard’s{' '}
              <strong>Tasks</strong> card by default.
            </p>
            <p>
              The task in Focus is the same one in your list. Check it off in either place and both
              update. If you use <strong>Short version</strong>, you can mark that version done and
              leave the full task open.
            </p>
          </section>
          <section>
            <h3>Give a task a date</h3>
            <p>
              Use the task’s pencil to open <strong>Schedule</strong>. You can set a due date or
              make the task repeat. Dashboard’s <strong>Coming up</strong> shows what’s due soon.
              For a view of just a few lists, add an <strong>Upcoming</strong> card of your own.
            </p>
          </section>
          <section>
            <h3>Look back or plan ahead</h3>
            <p>
              In <strong>History</strong>, pick a date and open <strong>Completed</strong> to see
              what you checked off. Star something you want to keep in <strong>Highlights</strong>,
              or write it down in <strong>Daily note</strong>. Switch to <strong>Week</strong> to
              look back over several days.
            </p>
            <p>
              Use <strong>Unfinished priorities</strong> to bring a task from the past week into
              today. To get a head start on another day, pick a future date and choose{' '}
              <strong>Plan your focus</strong>. You’ll see that plan on Dashboard when the day
              comes.
            </p>
          </section>
        </>
      );
    case 'areas-cards':
      return (
        <>
          <p>
            An Area holds the cards for one part of your life. A Home Area could have a repair
            checklist, a note with paint colors, and links you’ll need again.
          </p>
          <section>
            <h3>Make an Area</h3>
            <ol>
              <li>
                On a phone, open <strong>Menu</strong> at the bottom left and choose{' '}
                <strong>Add area</strong> in the sidebar. On desktop, use the <strong>+</strong>{' '}
                beside <strong>Areas</strong>.
              </li>
              <li>
                Name it and choose <strong>Create area</strong>.
              </li>
              <li>
                Start with <strong>Next actions</strong> or another starter card. Use{' '}
                <strong>Add card</strong> for something else.
              </li>
            </ol>
          </section>
          <section>
            <h3>Make room as it grows</h3>
            <p>
              To add your first tab, use the three dots next to the Area’s name to open{' '}
              <strong>Portal details</strong>, then choose <strong>Add tab…</strong>. After that,
              use the <strong>+</strong> next to the tabs. To group or reorder Areas, use{' '}
              <strong>Manage Areas</strong> in the sidebar.
            </p>
            <p>
              Drag cards by their top edge. On touch, hold the top edge until the card lifts, then
              drag. The three-dot menu on each card opens <strong>Card settings</strong>, where you
              can change its width or move it with <strong>Move to</strong>.
            </p>
            <p>
              When a card offers <strong>Pin to Dashboard</strong>, pinning shows the same card on
              Dashboard. Edits you make there also show up on the card’s original board.
            </p>
          </section>
          <section>
            <h3>Find it again</h3>
            <p>
              Open <strong>Search</strong> in the top bar. Pick <strong>All HQ</strong> to look
              across boards, or use <strong>Search all HQ</strong> when your current page has no
              matches.
            </p>
          </section>
          <HelpExample name="area" />
        </>
      );
    case 'card-reference':
      return <CardReference />;
    case 'workflows':
      return <ExampleWorkflows />;
    case 'places-people':
      return <PlacesAndPeople />;
    case 'backups':
      return <BackupGuide bridge={bridge} />;
    case 'music':
      return (
        <>
          <p>
            Open <strong>Music</strong> and choose Quiet Keys, Slow Current, or Coffee House Bump.
            These tracks play without a Spotify account and keep playing as you move around HQ.
            Pause from the music dock. If the volume slider is unavailable, use your device’s volume
            controls.
          </p>
          <section>
            <h3>Connect Spotify</h3>
            <p>
              For in-app Spotify playback you’ll need Spotify Premium and your own app in the
              Spotify developer dashboard. In HQ, open{' '}
              <strong>Music → Advanced Spotify setup</strong>. In your Spotify app, enable Web API
              and Web Playback SDK, then add the redirect URI HQ shows. Back in HQ, paste the app’s{' '}
              <strong>Spotify Client ID</strong>
              and choose <strong>Connect Spotify</strong>.
            </p>
            <p>
              Once connected, expand the dock and open <strong>Music settings</strong>. Under{' '}
              <strong>Spotify playlists</strong>, pick a playlist or choose{' '}
              <strong>Custom playlist</strong> to paste your own link. Choose{' '}
              <strong>Play playlist</strong> to start it.
            </p>
          </section>
          <section>
            <h3>Track credits</h3>
            <p>
              Quiet Keys and Slow Current are loops made for HQ.{' '}
              <a
                href="https://opengameart.org/content/coffee-house-bump"
                target="_blank"
                rel="noreferrer"
              >
                Coffee House Bump
              </a>{' '}
              is by OatCog, released under{' '}
              <a
                href="https://creativecommons.org/publicdomain/zero/1.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC0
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
          onChange={(event) => navigateRoute('#help/' + event.currentTarget.value)}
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
              <a
                href={routeHref(`#help/${slug}`)}
                aria-current={slug === topic ? 'page' : undefined}
              >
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
