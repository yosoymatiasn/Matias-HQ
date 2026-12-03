import { useState } from 'react';
import type { AppearanceDraft, AppearanceSession } from '../../state/appearance';
export function Appearance({ session }: { session: AppearanceSession }) {
  const { opening } = session;
  const [draft, setDraft] = useState<AppearanceDraft>({ ...opening.initial });
  function change(patch: Partial<AppearanceDraft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    session.preview(next);
  }
  const choices = opening.spacing.map(({ id, label }) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));
  return (
    <>
      <h2 id="appearance-title">Appearance</h2>
      <form
        method="dialog"
        onSubmit={(event) => {
          if (
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'apply' &&
            !session.commit(draft)
          )
            event.preventDefault();
        }}
      >
        <div data-appearance-fields="">
          <fieldset className="appearance-palettes">
            <legend className="visually-hidden">Palette</legend>
            {opening.palettes.map(({ id, name, description }) => (
              <label key={id} className="appearance-palette">
                <input
                  type="radio"
                  name="palette"
                  value={id}
                  checked={draft.palette === id}
                  onChange={() => change({ palette: id })}
                />
                <span className="appearance-palette-card">
                  <span className="appearance-samples" aria-hidden="true">
                    <span className="appearance-sample" data-palette={id} data-theme="light">
                      <span />
                    </span>
                    <span className="appearance-sample" data-palette={id} data-theme="dark">
                      <span />
                    </span>
                  </span>
                  <span className="appearance-palette-label">
                    <strong>{name}</strong>
                    <small>{description}</small>
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <fieldset className="appearance-modes">
            <legend className="visually-hidden">Mode</legend>
            {(['light', 'dark'] as const).map((mode) => (
              <label key={mode}>
                <input
                  type="radio"
                  name="mode"
                  value={mode}
                  checked={draft.mode === mode}
                  onChange={() => change({ mode })}
                />
                <span>{mode === 'light' ? 'Light' : 'Dark'}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="appearance-spacing">
            <legend>Grid spacing</legend>
            <label>
              Default
              <select
                name="gridSpacing"
                value={draft.gridSpacing}
                onChange={(event) => change({ gridSpacing: event.currentTarget.value })}
              >
                {choices}
              </select>
            </label>
            {opening.portalId ? (
              <label>
                This page
                <select
                  name="pageGridSpacing"
                  value={draft.pageGridSpacing}
                  onChange={(event) => change({ pageGridSpacing: event.currentTarget.value })}
                >
                  <option value="">Use default</option>
                  {choices}
                </select>
              </label>
            ) : null}
          </fieldset>
        </div>
        <div className="dialog-actions">
          <button type="submit" value="cancel">
            Cancel
          </button>
          <button type="submit" className="primary" value="apply">
            Apply
          </button>
        </div>
      </form>
    </>
  );
}
