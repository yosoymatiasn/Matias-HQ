import { useRef, useState } from 'react';
import type { SearchSession } from '../../state/search';
export function SearchDialog({ session }: { session: SearchSession }) {
  const [query, setQuery] = useState(''),
    [scope, setScope] = useState(session.current?.value ?? '');
  const scopeSelect = useRef<HTMLSelectElement>(null);
  const results = session.read(query, scope);
  return (
    <>
      <div className="hq-search-heading">
        <h2 id="hq-search-title">Search HQ</h2>
        <form method="dialog">
          <button type="submit" className="portal-icon-button" aria-label="Close search">
            ×
          </button>
        </form>
      </div>
      <div className="hq-search-fields">
        <input
          type="search"
          id="hq-search-input"
          placeholder="Search…"
          aria-label="Search HQ"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        <select
          id="hq-search-scope"
          ref={scopeSelect}
          aria-label="Search in"
          value={scope}
          onChange={(e) => setScope(e.currentTarget.value)}
        >
          {session.current && (
            <option value={session.current.value}>{session.current.label}</option>
          )}
          <option value="">All HQ</option>
        </select>
      </div>
      <p
        id="hq-search-status"
        role="status"
        className={results.hidden ? 'visually-hidden' : undefined}
      >
        {results.status}
      </p>
      {scope && query.trim() && results.rows.length === 0 && (
        <button
          type="button"
          className="text-button hq-search-widen"
          onClick={() => {
            setScope('');
            scopeSelect.current?.focus();
          }}
        >
          Search all HQ
        </button>
      )}
      <div id="hq-search-results" aria-label="Search results">
        {results.rows.map((row) => (
          <button
            key={row.index}
            type="button"
            className="hq-search-result"
            data-hq-result={row.index}
            onClick={() => session.open(row.index)}
          >
            <span>
              <strong>{row.title}</strong>
              <small>{row.context}</small>
            </span>
            <small className="hq-result-type">{row.type}</small>
          </button>
        ))}
      </div>
    </>
  );
}
