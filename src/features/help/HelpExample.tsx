import dashboard from './examples/dashboard.png';
import weekendTrip from './examples/weekend-trip.png';
import personProfile from './examples/person-profile.png';

const examples = {
  dashboard: {
    image: dashboard,
    height: 831,
    alt: 'Dashboard with two Focus priorities, upcoming trip tasks, and a pinned Weekend plan note.',
    caption: 'Example dashboard with today’s priorities, upcoming deadlines, and a pinned note.',
  },
  area: {
    image: weekendTrip,
    height: 763,
    alt: 'Weekend trip Area with Planning and Reference tabs, a checklist, a note, and travel links.',
    caption: 'Example trip Area with a checklist, a plan, and travel links together.',
  },
  person: {
    image: personProfile,
    height: 557,
    alt: 'Jordan Lee’s People profile with a birthday, location, a note, and a dated reminder.',
    caption: 'Example People profile with optional details and a birthday reminder.',
  },
};

export function HelpExample({ name }: { name: keyof typeof examples }) {
  const { image, height, alt, caption } = examples[name];
  return (
    <figure className="hq-help-example">
      <img src={image} alt={alt} width={916} height={height} loading="lazy" decoding="async" />
      <figcaption>
        <span>{caption}</span>
        <a href={image} target="_blank" rel="noreferrer">
          View full size
        </a>
      </figcaption>
    </figure>
  );
}
