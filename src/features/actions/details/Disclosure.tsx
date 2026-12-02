import type { ReactNode } from 'react';
export function Disclosure({
  label,
  summary,
  children,
}: {
  label: string;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <details className="editor-disclosure">
      <summary>
        {label}
        {summary && <span className="editor-disclosure-value">{summary}</span>}
      </summary>
      <div className="editor-disclosure-body">{children}</div>
    </details>
  );
}
