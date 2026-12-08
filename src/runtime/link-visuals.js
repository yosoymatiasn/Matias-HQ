import { readSiteIconChoice, siteIconChoice, siteIconChoices, safeURL } from '../domain/links';
import { state } from './app.js';
import { esc } from './html.js';
import { hqMediaAsset } from './media.js';
import { editorDisclosure } from './portal-cards.js';
export function validLinkVisual(value) {
  return (
    value === undefined ||
    Boolean(
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (value.icon === undefined || (typeof value.icon === 'string' && value.icon.length <= 12)) &&
      (value.mediaId === undefined || (typeof value.mediaId === 'string' && value.mediaId)) &&
      (value.hideFavicon === undefined || typeof value.hideFavicon === 'boolean'),
    )
  );
}
export function validLinkLayout(value) {
  return value === undefined || value === 'list' || value === 'grid';
}
export function linkVisualFields(visual, automatic = false, label = 'Appearance') {
  return editorDisclosure(
    label,
    `
    <label>Icon <input name="linkIcon" maxlength="12" placeholder="Emoji or initials" value="${esc(visual?.icon)}"></label>
    ${
      state.media?.length
        ? `<label>Image from Media Library<select name="linkMedia">
      <option value="">None</option>
      ${state.media.map((photo, index) => `<option value="${esc(photo.id)}"${photo.id === visual?.mediaId ? ' selected' : ''}>${esc(photo.title || `Photo ${index + 1}`)}</option>`).join('')}
    </select></label>`
        : ''
    }
    ${automatic ? `<label>Site icon<select name="siteIcon">${siteIconChoices.map(([value, title]) => `<option value="${value}"${value === siteIconChoice(visual?.hideFavicon) ? ' selected' : ''}>${title}</option>`).join('')}</select></label>` : ''}
  `,
    visual ? 'Custom' : '',
  );
}
export function readLinkVisual(fields, current) {
  if (!fields.linkIcon) return current;
  return linkVisualFromDraft(
    fields.linkIcon.value,
    fields.linkMedia?.value,
    fields.siteIcon ? readSiteIconChoice(fields.siteIcon.value) : current?.hideFavicon,
  );
}
export function linkVisualFromDraft(rawIcon, mediaId, hideFavicon) {
  const icon = rawIcon.trim().slice(0, 12);
  const media = hqMediaAsset(mediaId);
  return icon || media || hideFavicon !== undefined
    ? {
        ...(icon
          ? {
              icon,
            }
          : {}),
        ...(media
          ? {
              mediaId: media.id,
            }
          : {}),
        ...(hideFavicon !== undefined
          ? {
              hideFavicon,
            }
          : {}),
      }
    : undefined;
}
export function linkLayoutField(layout) {
  return `<label>Link layout<select name="linkLayout">
    <option value="list"${layout === 'grid' ? '' : ' selected'}>Compact list</option>
    <option value="grid"${layout === 'grid' ? ' selected' : ''}>Visual grid</option>
  </select></label>`;
}
export function linkVisualMarkup(visual, url, name) {
  const photo = hqMediaAsset(visual?.mediaId);
  if (photo)
    return `<span class="link-visual link-visual-photo" aria-hidden="true"><img src="${esc(photo.image)}" alt="" loading="lazy" draggable="false"></span>`;
  if (visual?.icon)
    return `<span class="link-visual" aria-hidden="true">${esc(visual.icon)}</span>`;
  if (!url || visual?.hideFavicon) return '';
  const fallback = Array.from(name.trim())[0]?.toUpperCase() || '↗';
  const favicon =
    visual?.hideFavicon === false && safeURL(url)
      ? new URL('/favicon.ico', new URL(url).origin).href
      : '';
  return `<span class="link-visual" aria-hidden="true"><span>${esc(fallback)}</span>${favicon ? `<img data-link-favicon src="${esc(favicon)}" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">` : ''}</span>`;
}
let initialized = false;
export function initializeLinkVisualsModule() {
  if (initialized) return;
  initialized = true;
  document.addEventListener(
    'error',
    (event) => {
      if (event.target.closest?.('[data-react-owned]')) return;
      if (event.target.hasAttribute?.('data-link-favicon')) event.target.remove();
    },
    true,
  );
}
