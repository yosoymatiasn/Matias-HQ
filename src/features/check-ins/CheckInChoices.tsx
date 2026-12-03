import type { SettingsOption } from '../../state/card-settings';

export function CheckInChoices({
  options,
  selected,
  onChange,
}: {
  options: readonly SettingsOption[];
  selected: readonly string[];
  onChange(next: string[]): void;
}) {
  return (
    <fieldset className="check-in-choices" data-card-check-ins="">
      <legend>Check-ins to show</legend>
      {options.length > 0 ? (
        options.map(({ value, label }) => (
          <label key={value}>
            <input
              type="checkbox"
              name="cardCheckIn"
              value={value}
              checked={selected.includes(value)}
              onChange={(event) =>
                onChange(
                  event.currentTarget.checked
                    ? [...selected, value]
                    : selected.filter((id) => id !== value),
                )
              }
            />
            <span>{label}</span>
          </label>
        ))
      ) : (
        <p className="empty">Use the card to set up a Yes or No check-in.</p>
      )}
    </fieldset>
  );
}
