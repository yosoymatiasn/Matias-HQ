import { useLayoutEffect, useRef, useState } from 'react';
import type {
  CardCreationDraft,
  CardCreationHosts,
  CardCreationSession,
} from '../../state/card-creation';
import { UpcomingSettings } from './UpcomingSettings';
import { CheckInChoices } from '../check-ins/CheckInChoices';

export function CardCreation({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: CardCreationHosts;
  session: CardCreationSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const initial = session.opening;
  const [type, setType] = useState(initial.choices[0]!.value);
  const [width, setWidth] = useState('full');
  const [upcoming, setUpcoming] = useState(initial.upcoming);
  const [checkInIds, setCheckInIds] = useState<string[]>([]);
  const draft = useRef<CardCreationDraft>({
    type,
    width,
    title: '',
    tint: 'neutral',
    tab: initial.selectedTab,
    sources: upcoming.sources,
    days: upcoming.days,
    checkInIds,
  });
  draft.current = {
    ...draft.current,
    type,
    width,
    sources: upcoming.sources,
    days: upcoming.days,
    checkInIds,
  };
  registerSubmit(() => session.create(draft.current));
  const selected = initial.choices.find((choice) => choice.value === type)!;
  useLayoutEffect(() => {
    hosts.submit.disabled =
      type === 'upcoming' && upcoming.sources.tasks === null && upcoming.sources.nyc === null;
  }, [hosts.submit, type, upcoming]);
  return (
    <div className="card-editor-fields">
      <label>
        Type
        <select
          name="cardType"
          value={type}
          onChange={(event) => {
            const next = initial.choices.find(
              (choice) => choice.value === event.currentTarget.value,
            )!;
            setType(next.value);
            if (!next.wide && width === 'wide') setWidth('full');
          }}
        >
          {initial.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Title
        <input
          name="cardTitle"
          maxLength={250}
          onChange={(event) => {
            draft.current.title = event.currentTarget.value;
          }}
        />
      </label>
      {type === 'check-ins' && (
        <CheckInChoices
          options={initial.checkInOptions}
          selected={checkInIds}
          onChange={setCheckInIds}
        />
      )}
      {initial.choices.some((choice) => choice.value === 'upcoming') && (
        <fieldset
          className="upcoming-config"
          data-upcoming-config
          hidden={type !== 'upcoming'}
          disabled={type !== 'upcoming'}
        >
          <UpcomingSettings
            creation
            session={{
              initial: { upcoming: initial.upcoming },
              describeUpcoming: session.describeUpcoming,
              changeUpcoming(sources, days) {
                setUpcoming({ ...initial.upcoming, sources, days });
                return true;
              },
            }}
          />
        </fieldset>
      )}
      <fieldset
        className="card-width-field card-icon-field"
        hidden={!selected.width}
        disabled={!selected.width}
      >
        <legend>Width</legend>
        <div className="card-icon-options">
          {['half', 'full', 'wide'].map((value) => (
            <label
              className="card-icon-option"
              key={value}
              hidden={value === 'wide' && !selected.wide}
            >
              <input
                className="visually-hidden"
                type="radio"
                name="cardWidth"
                value={value}
                aria-label={value[0]!.toUpperCase() + value.slice(1)}
                checked={width === value}
                disabled={value === 'wide' && !selected.wide}
                onChange={() => setWidth(value)}
              />
              <span className="card-width-icon" data-width-icon={value} aria-hidden="true" />
              <span className="card-choice-label">{value[0]!.toUpperCase() + value.slice(1)}</span>
            </label>
          ))}
        </div>
        <p className="quiet-message" data-card-width-note role="status" />
      </fieldset>
      <fieldset className="card-colors">
        <legend>Card color</legend>
        {initial.colors.map((color) => (
          <label className="card-color" key={color.value}>
            <input
              className="visually-hidden"
              type="radio"
              name="cardTint"
              value={color.value}
              defaultChecked={color.value === 'neutral'}
              onChange={() => {
                draft.current.tint = color.value;
              }}
            />
            <span className="card-color-swatch" data-card-tint={color.value} aria-hidden="true" />
            <span className="card-color-name">{color.label}</span>
          </label>
        ))}
      </fieldset>
      {initial.tabs.length > 0 && (
        <label>
          Tab
          <select
            name="cardTab"
            defaultValue={initial.selectedTab}
            onChange={(event) => {
              draft.current.tab = event.currentTarget.value;
            }}
          >
            {initial.tabs.map((tab) => (
              <option key={tab.value} value={tab.value}>
                {tab.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
