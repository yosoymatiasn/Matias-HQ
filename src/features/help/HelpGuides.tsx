import { routeHref } from '../../app/navigation';
import { Fragment } from 'react';
import { peopleDirectoryURL } from '../../domain/people-routes';
import { HelpExample } from './HelpExample';

export function CardReference() {
  const cards = [
    {
      name: 'Checklist',
      description: (
        <>
          A list to work through, like groceries or errands. Start with{' '}
          <strong>Add an item…</strong>. Use the pencil on an item to open <strong>Schedule</strong>{' '}
          and set a date or repeat.
        </>
      ),
    },
    {
      name: 'Links',
      description: (
        <>
          A home for things you’ll want to open again, like a booking page or an Obsidian note. On a
          compact Links card that already has links, <strong>Add link</strong> is in the card’s
          three-dot menu.
        </>
      ),
    },
    {
      name: 'Note',
      description: (
        <>
          A place to jot something down. Click or tap the note to write. For a short note on
          Dashboard, you can use <strong>Card settings → View → Compact</strong>.
        </>
      ),
    },
    {
      name: 'Gallery',
      description: (
        <>
          Select <strong>Add photo</strong>, then upload an image or use{' '}
          <strong>Choose from Media</strong> to reuse one. Select a thumbnail to view the photo. Use
          the pencil on the thumbnail to change the caption or crop. A photo can have a different
          crop on each card.
        </>
      ),
    },
    {
      name: 'Upcoming',
      description: (
        <>
          A look at what’s due from the lists you choose. A trip’s Upcoming card could show just its
          packing and booking lists. Add or reschedule tasks in their own lists.
        </>
      ),
    },
    {
      name: 'Check-in',
      description: (
        <>
          A daily question, like “Did I get outside?” Tap a date to cycle through{' '}
          <strong>Yes</strong>, <strong>No</strong>, and <strong>Not logged</strong>. The note icon
          beside the dates opens today’s note. To fill in a past day, pick it in{' '}
          <strong>History</strong> and look under <strong>Check-ins</strong>. Choose{' '}
          <strong>Show unlogged</strong> if the check-in is missing. Dashboard’s check-in reminder
          in <strong>Today’s Focus</strong> starts counting from the day you create the card.
        </>
      ),
    },
    {
      name: 'Routine',
      description: (
        <>
          A set of steps you do again, like clearing the desk and setting out tomorrow’s work.
          Schedule the steps that repeat. For a routine in an Area or on Pinboard, use{' '}
          <strong>Card settings → On Dashboard</strong> to show it all day or during a time window.
        </>
      ),
    },
    {
      name: 'Reading rotation',
      description: (
        <>
          Keep the next few things you want to read together. Use{' '}
          <strong>Manage readings → Add reading</strong> to save a link or some text.{' '}
          <strong>Another</strong> switches to a different reading and <strong>Mark as read</strong>{' '}
          records your progress.
        </>
      ),
    },
    {
      name: 'Favorites',
      description: (
        <>
          If you’ve connected Spotify, expand the dock while a track is playing and choose{' '}
          <strong>Save to Favorites</strong>. The first time, HQ asks where to put the card.
        </>
      ),
    },
  ];
  return (
    <>
      <p>
        <strong>Add card</strong> shows what you can make on the current page. Dashboard, Pinboard,
        and Areas have the widest selection. Favorites starts in the Spotify player.
      </p>
      <dl className="hq-help-catalog">
        {cards.map(({ name, description }) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd>
              <p>{description}</p>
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
      <section>
        <h3>Sunday reset</h3>
        <p>
          Make a <strong>Routine</strong> with three steps you actually do on Sundays. For example,
          clear your inbox, check what’s due, and plan a few meals. Repeat those steps on Sundays.
          Keep one-off jobs in a <strong>Checklist</strong>. On Sunday, look through{' '}
          <strong>Coming up</strong> and pick something for Monday’s Focus from{' '}
          <strong>History</strong>.
        </p>
      </section>
      <section>
        <h3>A half hour to study</h3>
        <p>
          In a Study Area, keep the articles you’re reading in a <strong>Reading rotation</strong>{' '}
          and a <strong>Note</strong> for anything worth keeping. Add “Read the next chapter” to a
          Checklist and pull it into <strong>Today’s Focus</strong>. When you finish, mark the
          chapter as read and check off the task.
        </p>
      </section>
      <section>
        <h3>A weekend trip</h3>
        <p>
          Make a Weekend trip Area. Put “Download the offline map” and “Pack a rain layer” on a{' '}
          <strong>Checklist</strong>, save the train timetable in <strong>Links</strong>, and sketch
          out Saturday in a <strong>Note</strong>. Pin the plan to Dashboard if you want it there
          while you get ready.
        </p>
      </section>
      <section>
        <h3>Something to do this weekend</h3>
        <p>
          Save a listing for an outdoor film in <strong>Around Town</strong>. Add the date under{' '}
          <strong>Schedule</strong> and mark it <strong>Free</strong> under <strong>Details</strong>
          . The next time you’re making plans, look under <strong>Coming up → This weekend</strong>{' '}
          for the events you saved.
        </p>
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
          Use <strong>Saved links → Add link</strong> for a place you’d like to go or an event you
          might want to catch. Pick a category if you have one. Under <strong>Details</strong>, mark
          a link <strong>Nearby</strong>, <strong>Free</strong>, or <strong>Drop-in</strong> to find
          it again with the filters. Choose <strong>Clear filters</strong> if nothing matches.
        </p>
        <p>
          For a dated event, open <strong>Schedule → Add schedule</strong>, then fill in{' '}
          <strong>Event date</strong>. You can change <strong>Repeat</strong> for an event that
          happens regularly. Check the time zone if the event is somewhere else.
        </p>
        <p>
          <strong>Coming up</strong> looks at the events you’ve saved. Switch between{' '}
          <strong>Next 3 days</strong>, <strong>Tonight</strong>, and <strong>This weekend</strong>.
        </p>
        <a className="hq-help-text-link" href={routeHref('#around-nyc')}>
          Open Around Town
        </a>
      </section>
      <section>
        <h3>People</h3>
        <p>
          Open <strong>People</strong> from the <strong>Profile and preferences</strong> menu at the
          top right, or find it in Search. <strong>Add person</strong> just needs a name. A profile
          can be in several Areas, or none. <strong>Everyone</strong> lists each person once.{' '}
          <strong>By Area</strong> groups them and puts people without an Area under{' '}
          <strong>No Area</strong>.
        </p>
        <p>
          Each profile starts with <strong>Notes</strong> and <strong>Reminders</strong>. Add a
          birthday, a location, or how you know each other under <strong>Optional details</strong>.
          People’s <strong>Coming up</strong> shows birthdays and dated reminders for the next 30
          days.
        </p>
        <a className="hq-help-text-link" href={routeHref(peopleDirectoryURL)}>
          Open People
        </a>
        <HelpExample name="person" />
      </section>
      <section>
        <h3>Keep a roster in an Area</h3>
        <ol>
          <li>
            Choose <strong>Add tab → Add People tab</strong>. On an Area without tabs, start with{' '}
            <strong>Portal details → Add tab…</strong>.
          </li>
          <li>
            Choose <strong>Add person</strong> in the roster. Type a name, then pick an existing
            person or choose <strong>Create new person</strong>. Use <strong>All people</strong> to
            get back to the directory.
          </li>
        </ol>
        <p>
          Use <strong>Area membership</strong> in a person’s editor to change their Areas.{' '}
          <strong>Remove from Area</strong> takes a person off that roster. Removing the People tab
          clears the whole Area’s roster. Use <strong>Delete person</strong> only if you want to
          delete the profile everywhere.
        </p>
      </section>
    </>
  );
}
