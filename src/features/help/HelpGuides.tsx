import { Fragment } from 'react';
import { peopleDirectoryURL } from '../../domain/people-routes';
import { HelpExample } from './HelpExample';

export function CardReference() {
  const cards = [
    {
      name: 'Checklist',
      use: 'Track one-off tasks, reminders, packing lists, and projects.',
      tip: (
        <>
          Choose <strong>Add an item…</strong> to start. Open an item’s <strong>Schedule</strong> to
          give it a date or a repeat, then pull your next actions into Today’s Focus.
        </>
      ),
    },
    {
      name: 'Links',
      use: 'Keep links to websites, documents, and notes together by topic.',
      tip: (
        <>
          Choose <strong>Add link</strong> and give it a name you’ll recognize in Search. On a
          compact Links card that already has links, find <strong>Add link</strong> in the card’s
          options menu.
        </>
      ),
    },
    {
      name: 'Note',
      use: 'Keep plans, reference text, or meeting notes alongside the relevant tasks.',
      tip: (
        <>
          Click the note to write. For a short reminder pinned to Dashboard, try{' '}
          <strong>Card settings → View → Compact</strong>.
        </>
      ),
    },
    {
      name: 'Gallery',
      use: 'Keep visual references, inspiration, or trip photos together.',
      tip: (
        <>
          Add photos from Media Library or upload them. Open a photo to view it, then use its pencil
          to edit the caption or crop. The same photo can be reused with a different crop on each
          card.
        </>
      ),
    },
    {
      name: 'Upcoming',
      use: 'See dated items from several lists together.',
      tip: (
        <>
          Choose the lists to include when creating the card. Add the actual tasks in those lists
          and set their dates there. Try an Upcoming card scoped to a single project.
        </>
      ),
    },
    {
      name: 'Check-in',
      use: 'Log a daily answer to a question such as “Went for a walk?”',
      tip: (
        <>
          Name the question so Yes means you met your goal. Tap a date to cycle through Yes, No, and
          unanswered. Open <strong>History → Check-ins</strong> to add a note or catch up on an
          earlier day.
        </>
      ),
    },
    {
      name: 'Routine',
      use: 'Follow a repeatable sequence such as closing the kitchen or doing a weekly reset.',
      tip: (
        <>
          Add steps and schedule the ones that repeat. Open{' '}
          <strong>Card settings → On Dashboard</strong> and use <strong>Show on Dashboard</strong>{' '}
          to choose whether the routine appears. You can also schedule a Checklist item for a single
          recurring task.
        </>
      ),
    },
    {
      name: 'Reading rotation',
      use: 'Cycle through articles, books, or notes at your own pace.',
      tip: (
        <>
          Open <strong>Manage readings → Add reading</strong> and add text or a link. Use{' '}
          <strong>Another</strong> to switch or <strong>Mark as read</strong> to log progress. A
          routine step can point to the same rotation.
        </>
      ),
    },
    {
      name: 'Favorites',
      use: 'Keep tracks you save from the connected Spotify player.',
      tip: (
        <>
          While a Spotify track plays, expand the dock and choose <strong>Save to Favorites</strong>
          . The first save creates the card on the board you choose.
        </>
      ),
    },
  ];
  return (
    <>
      <p>
        Open <strong>Add card</strong> on Dashboard, Pinboard, or an Area to see the cards you can
        create there. People profiles offer Checklist, Links, Note, Gallery, Upcoming, and Check-in.
        The Spotify player creates your Favorites card when you first save a track.
      </p>
      <dl className="hq-help-catalog">
        {cards.map(({ name, use, tip }) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd>
              <p>{use}</p>
              <p>{tip}</p>
            </dd>
          </Fragment>
        ))}
      </dl>
    </>
  );
}

export function ExampleWorkflows() {
  return (
    <>
      <p>Start with one workflow and add cards when you need a place for something.</p>
      <section>
        <h3>Plan a weekly reset</h3>
        <ol>
          <li>
            Create a <strong>Routine</strong> with steps such as clear your inbox, check deadlines,
            and plan meals. Schedule Sunday steps for Sundays.
          </li>
          <li>
            Put dated commitments in a <strong>Checklist</strong>. Look at Dashboard’s{' '}
            <strong>Coming up</strong> to see the next few days.
          </li>
          <li>
            Open <strong>History → Week</strong> to review highlights and check-ins. Pick a future
            day and use <strong>Plan your focus</strong> to line up your next priorities.
          </li>
        </ol>
      </section>
      <section>
        <h3>Set up a study or reading session</h3>
        <ol>
          <li>
            Create a Study Area with a <strong>Reading rotation</strong> for articles or chapters
            and a <strong>Note</strong> for takeaways.
          </li>
          <li>
            Add an action to a <strong>Checklist</strong>, then pick it from{' '}
            <strong>Today’s Focus → Add task</strong>. Attach the source link to the task so it’s
            ready when you start.
          </li>
          <li>
            Open <strong>Music</strong> for background audio. After reading, use{' '}
            <strong>Mark as read</strong> and check off the task to log the session.
          </li>
        </ol>
      </section>
      <section>
        <h3>Plan a trip or a personal project</h3>
        <ol>
          <li>
            Make one Area and add tabs such as Planning and Reference. Keep next actions in a{' '}
            <strong>Checklist</strong>, booking pages in <strong>Links</strong>, and visual ideas in
            a <strong>Gallery</strong>.
          </li>
          <li>
            Date key tasks and add an <strong>Upcoming</strong> card scoped to the project. Pin only
            the list you need regularly to Dashboard.
          </li>
        </ol>
      </section>
      <section>
        <h3>Find something to do this weekend</h3>
        <ol>
          <li>
            Save an event link in <strong>Around Town</strong>, add its schedule, and mark it Free,
            Nearby, or Drop-in when relevant.
          </li>
          <li>
            Open Around Town’s <strong>Coming up → This weekend</strong> to compare saved events.
            Keep a Checklist in an Area for anything you need to book or bring.
          </li>
        </ol>
      </section>
    </>
  );
}

export function PlacesAndPeople() {
  return (
    <>
      <section>
        <h3>Around Town</h3>
        <p>
          Open <strong>Around Town</strong> in the sidebar to save local places, classes, or event
          listings. Use <strong>Add link</strong> in <strong>Saved links</strong>, then file it in a
          category.
        </p>
        <p>
          Add a <strong>Schedule</strong> and enter the <strong>Event date</strong> for a one-time
          event. Change <strong>Repeat</strong> for a recurring event. The time zone defaults to
          your browser’s time zone. Mark places <strong>Nearby</strong>, <strong>Free</strong>, or{' '}
          <strong>Drop-in</strong> to filter later, or look in <strong>Coming up</strong> for{' '}
          <strong>Tonight</strong>, <strong>This weekend</strong>, and <strong>Next 3 days</strong>.
        </p>
        <a className="hq-help-text-link" href="#around-nyc">
          Open Around Town
        </a>
      </section>
      <section>
        <h3>People directory</h3>
        <p>
          Open <strong>People directory</strong> from the account menu beside{' '}
          <strong>Media Library</strong>, or find it in <strong>Search</strong>. It opens even when
          it’s empty. Choose <strong>Add person</strong> and enter a name to start.{' '}
          <strong>Everyone</strong> lists each person once. <strong>By Area</strong> groups them by
          roster, with <strong>No Area</strong> for people who haven’t joined one.
        </p>
        <a className="hq-help-text-link" href={peopleDirectoryURL}>
          Open People directory
        </a>
      </section>
      <section>
        <h3>Area rosters</h3>
        <p>
          In an Area, choose <strong>Add tab → Add People tab</strong>. If the Area has no tabs,
          start from <strong>Portal details → Add tab…</strong>. The <strong>People</strong> tab
          shows that Area’s roster. Use <strong>All people</strong> to return to the directory. If
          you used an older beta, find your existing profiles under{' '}
          <strong>By Area → No Area</strong>
          until you add them to a roster.
        </p>
        <p>
          Choose <strong>Add person</strong> from a roster and type a name. Select a matching
          profile to add that person to this Area, or choose <strong>Create new person</strong>. To
          manage memberships from a profile, open its editor and choose{' '}
          <strong>Optional details → Areas</strong>.
        </p>
        <p>
          Use <strong>Options for People → Remove tab</strong> to hide the roster. Its memberships
          are still available in the directory.
        </p>
      </section>
      <section>
        <h3>People profiles</h3>
        <p>
          Each profile has its own <strong>Notes</strong> and <strong>Reminders</strong> cards.
          Under <strong>Optional details</strong>, you can also add a birthday, location, or how you
          know the person. Use a <strong>Links</strong> card for websites, documents, or notes.
          Birthdays and dated reminders appear under <strong>Coming up</strong> in People for the
          next 30 days.
        </p>
        <HelpExample name="person" />
        <p>
          Removing someone from an Area updates that roster. <strong>Delete person</strong> removes
          their profile from the directory and every roster. Profiles from the old directory appear
          under <strong>No Area</strong> until you assign them. Older person reference links move
          into a Links card automatically.
        </p>
      </section>
    </>
  );
}
