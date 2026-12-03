import type { ReactNode, Ref } from 'react';
export function Disclosure({
  label,
  summary,
  children,
  detailsRef,
}: {
  label: string;
  summary?: string;
  children: ReactNode;
  detailsRef?: Ref<HTMLDetailsElement>;
}) {
  return (
    <details className="editor-disclosure" ref={detailsRef}>
      <summary>
        {label}
        {summary && <span className="editor-disclosure-value">{summary}</span>}
      </summary>
      <div className="editor-disclosure-body">{children}</div>
    </details>
  );
}
