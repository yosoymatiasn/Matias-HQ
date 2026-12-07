import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, Ref } from 'react';

const suggestedIcons = [
  { value: '🏠', label: 'Home' },
  { value: '💼', label: 'Work' },
  { value: '📅', label: 'Calendar' },
  { value: '📝', label: 'Notes' },
  { value: '📚', label: 'Reading' },
  { value: '🎓', label: 'Learning' },
  { value: '❤️', label: 'Health' },
  { value: '👥', label: 'People' },
  { value: '📍', label: 'Places' },
  { value: '🎵', label: 'Music' },
  { value: '🔗', label: 'Link' },
  { value: '⭐', label: 'Favorite' },
];

export function IconPickerField({
  label,
  name,
  initialValue,
  maxLength,
  placeholder,
  inputRef,
}: {
  label: string;
  name: string;
  initialValue: string;
  maxLength: number;
  placeholder?: string;
  inputRef: Ref<HTMLInputElement>;
}) {
  const pickerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const selected = value.trim();

  function closeOnEscape(event: KeyboardEvent) {
    if (!open || event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="hq-icon-picker" onKeyDown={closeOnEscape}>
      <div className="hq-icon-field">
        <label>
          {label}
          <input
            ref={inputRef}
            type="text"
            name={name}
            maxLength={maxLength}
            placeholder={placeholder}
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
          />
        </label>
        <button
          className="hq-icon-picker-toggle"
          type="button"
          ref={trigger}
          aria-expanded={open}
          aria-controls={pickerId}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide icons' : 'Choose icon'}
        </button>
      </div>
      <div id={pickerId} hidden={!open} className="hq-icon-picker-panel">
        <div className="hq-icon-picker-options" role="group" aria-label="Suggested icons">
          {suggestedIcons.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name={pickerId}
                checked={value === selected}
                onChange={() => setValue(value)}
              />
              <span className="hq-icon-choice">
                <span className="hq-icon-glyph" aria-hidden="true">
                  {value}
                </span>
                {label}
              </span>
            </label>
          ))}
        </div>
        <button
          className="text-button hq-icon-picker-clear"
          type="button"
          disabled={!selected}
          onClick={() => {
            setValue('');
            trigger.current?.focus();
          }}
        >
          Clear icon
        </button>
      </div>
    </div>
  );
}
