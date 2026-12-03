import { useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ReadingDialogHosts,
  ReadingDialogOpening,
  ReadingDialogSession,
} from '../../state/reading-dialog';
import { ReadingLink } from './ReadingLink';
export function ReadingDocument({
  opening,
  hosts,
  session,
}: {
  opening: Extract<ReadingDialogOpening, { kind: 'document' }>;
  hosts: ReadingDialogHosts;
  session: ReadingDialogSession;
}) {
  const { item, copy } = opening;
  const [read, setRead] = useState(item.read);
  return (
    <>
      <div className="reading-document" lang={opening.lang}>
        {item.meta && <p className="reading-document-meta">{item.meta}</p>}
        {item.text && <div className="reading-document-text">{item.text}</div>}
        {item.url && (
          <ReadingLink url={item.url} external={item.external} className="text-button">
            {copy.open}
          </ReadingLink>
        )}
        <label className="reading-read-control">
          <input
            type="checkbox"
            data-reading-status
            checked={read}
            onChange={(event) => {
              const next = event.currentTarget.checked;
              if (session.toggle(item.id, next)) setRead(next);
            }}
          />{' '}
          {copy.mark}
        </label>
      </div>
      {opening.fromPool &&
        createPortal(
          <button
            type="button"
            className="text-button"
            data-return-reading-pool
            onClick={() => session.back()}
          >
            {copy.pool}
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
