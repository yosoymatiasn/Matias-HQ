import { useLayoutEffect, useState } from 'react';
import type { QuickDateSession } from '../../state/quick-date';

/** The shared popover shell retains placement and dismissal; React owns its fields. */
export function QuickDateFields({
  form,
  session,
}: {
  form: HTMLFormElement;
  session: QuickDateSession;
}) {
  const [value, setValue] = useState(session.dueDate);
  useLayoutEffect(() => {
    const submit = (event: SubmitEvent) => {
      event.preventDefault();
      session.save((event.submitter as HTMLButtonElement | null)?.value === 'clear' ? '' : value);
    };
    form.addEventListener('submit', submit);
    return () => form.removeEventListener('submit', submit);
  }, [form, session, value]);
  return (
    <>
      <label>
        Due date
        <input
          type="date"
          name="dueDate"
          value={value}
          ref={(input) => {
            // React's autoFocus runs while the popover is still hidden.
            // The native attribute lets showPopover focus the field when it opens.
            if (input) input.autofocus = true;
          }}
          onChange={(event) => setValue(event.currentTarget.value)}
        />
      </label>
      <div className="task-date-actions">
        <button type="submit" className="text-button" value="clear" formNoValidate>
          Clear date
        </button>
        <button type="submit" className="primary">
          Save
        </button>
      </div>
    </>
  );
}
