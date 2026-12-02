import { useState } from 'react';
import type { LinkVisual as Visual } from '../../domain/links';

function Favicon({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : (
    <img
      data-link-favicon
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

export function LinkVisual({ visual }: { visual: Visual }) {
  if (visual.kind === 'none') return null;
  if (visual.kind === 'photo')
    return (
      <span className="link-visual link-visual-photo" aria-hidden="true">
        <img src={visual.src} alt="" loading="lazy" draggable={false} />
      </span>
    );
  return (
    <span className="link-visual" aria-hidden="true">
      {visual.kind === 'icon' ? (
        visual.text
      ) : (
        <>
          <span>{visual.text}</span>
          {visual.favicon && <Favicon key={visual.favicon} src={visual.favicon} />}
        </>
      )}
    </span>
  );
}
