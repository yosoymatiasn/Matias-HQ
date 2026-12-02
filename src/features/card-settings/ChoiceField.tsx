import type { SettingsOption } from '../../state/card-settings';

export function ChoiceField({
  name,
  label,
  options,
  value,
  onChange,
  width = false,
  gallery = false,
  note,
}: {
  name: string;
  label: string;
  options: readonly SettingsOption[];
  value: string;
  onChange(value: string): void;
  width?: boolean;
  gallery?: boolean;
  note?: string;
}) {
  return (
    <fieldset className={`${width ? 'card-width-field ' : ''}card-icon-field`}>
      <legend>{label}</legend>
      <div className="card-icon-options">
        {options.map((option) => (
          <label className="card-icon-option" key={option.value}>
            <input
              className="visually-hidden"
              type="radio"
              name={name}
              value={option.value}
              aria-label={option.label}
              defaultChecked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {gallery && (
              <span
                className="gallery-option-icon"
                data-gallery-option={option.value}
                aria-hidden="true"
              />
            )}
            {width && (
              <span className="card-width-icon" data-width-icon={option.value} aria-hidden="true" />
            )}
            <span className="card-choice-label">{option.label}</span>
          </label>
        ))}
      </div>
      {width && (
        <p className="quiet-message" data-card-width-note role="status">
          {note}
        </p>
      )}
    </fieldset>
  );
}
