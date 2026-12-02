import type { ActionDetailsDraft } from '../../state/action-details';
export function ActionLinks({ links }: { links: ActionDetailsDraft['links'] }) {
  return links.length > 0 ? (
    <div className="task-links">
      {links.map((link, index) => {
        const external = new URL(link.url).protocol !== 'obsidian:';
        return (
          <a
            key={index}
            href={link.url}
            draggable={false}
            data-no-reorder=""
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {link.name} <span aria-hidden="true">↗</span>
          </a>
        );
      })}
    </div>
  ) : null;
}
