export const phoneLayoutQuery =
  '(max-width: 700px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)';

// The phone's audio controls live outside the scrollable page.
export function pageScrollContainer() {
  if (
    window.matchMedia(phoneLayoutQuery).matches &&
    document.documentElement.dataset.sandboxPreview === undefined
  )
    return document.querySelector('#main');
  return null;
}
