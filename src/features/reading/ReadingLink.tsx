import type { ReactNode } from 'react';
export function ReadingLink({
  url,
  external,
  className,
  itemId,
  children,
}: {
  url: string;
  external: boolean;
  className: string;
  itemId?: string;
  children: ReactNode;
}) {
  return (
    <a
      className={className}
      href={url}
      data-open-pool-reading={itemId}
      draggable={false}
      data-no-reorder=""
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
    >
      {children}
    </a>
  );
}
