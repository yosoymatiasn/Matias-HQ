import dashboard from './examples/dashboard.png';
import weekendTrip from './examples/weekend-trip.png';
import personProfile from './examples/person-profile.png';

const examples = {
  dashboard: {
    image: dashboard,
    height: 811,
    alt: 'Dashboard with two Focus priorities, upcoming trip tasks, and a pinned Weekend plan note.',
    caption: 'The Weekend plan note is pinned to Dashboard from the trip Area.',
  },
  area: {
    image: weekendTrip,
    height: 763,
    alt: 'Weekend trip Area with Planning and Reference tabs, a checklist, a note, and travel links.',
    caption: 'The three dots beside Weekend trip open Portal details.',
  },
  person: {
    image: personProfile,
    height: 557,
    alt: 'Jordan Lee’s People profile with a birthday, location, a note, and a dated reminder.',
    caption: 'Use the pencil beside Jordan’s name to edit the profile.',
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
