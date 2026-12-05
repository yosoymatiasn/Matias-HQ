import { readSiteIconChoice } from '../domain/links';
import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { dialog, removeListItem, state } from './app.js';
import { uid } from '../domain/id';
import { field } from './editor-routing.js';
import { toast } from './browser-feedback.js';
import { linkVisualFields, linkVisualFromDraft } from './link-visuals.js';
import { safePortalLink } from './obsidian-references.js';
import { portalById, portalCardItems, portalEditor } from './portal-cards.js';
export // Both renderers share source resolution, validation, writes and deletion/undo.
function editPortalLink(portalId, cardId, id) {
  if (
    window.hqBridge?.tryLinkEditor(
      {
        ownerId: portalId,
        cardId,
      },
      id,
    )
  )
    return;
  if (!comparisonRenderers) return;
  const portal = portalById(portalId);
  const card = portal?.cards.find((candidate) => candidate.id === cardId);
  if (!portal || card?.type !== 'links') return;
  const links = portalCardItems(portal, card);
  const link = links.find((item) => item.id === id);
  const editor = portalEditor(
    link ? 'Edit link' : 'Add link',
    field('Name', 'name', link?.name) +
      field('Address', 'url', link?.url ?? 'https://') +
      linkVisualFields(link?.visual, true),
    (fields) => {
      return commitPortalLink(
        {
          ownerId: portalId,
          cardId,
        },
        id,
        {
          name: fields.name.value,
          url: fields.url.value,
          icon: fields.linkIcon?.value,
          mediaId: fields.linkMedia?.value,
          hideFavicon: readSiteIconChoice(fields.siteIcon?.value),
        },
      );
    },
    link ? 'Save changes' : 'Add link',
    {
      secondaryAction: link
        ? '<button type="button" class="text-button item-remove-action" data-delete-link>Delete link</button>'
        : '',
    },
  );
  dialog.querySelector('[data-delete-link]')?.addEventListener('click', (event) => {
    removePortalLink(
      {
        ownerId: portalId,
        cardId,
      },
      id,
      event.detail === 0,
    );
  });
  return editor;
}
export function linkEditorItems(source) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((item) => item.id === source.cardId);
  return card?.type === 'links' ? portalCardItems(owner, card) : undefined;
}
export function commitPortalLink(source, id, draft) {
  const items = linkEditorItems(source);
  const existing = id ? items?.find((item) => item.id === id) : undefined;
  if (!items || (id && !existing)) return false;
  const name = draft.name.trim();
  const url = draft.url.trim();
  if (!safePortalLink(url) || !name) {
    toast('Enter a name and a web or Obsidian note address.');
    return false;
  }
  const visual =
    draft.icon === undefined
      ? existing?.visual
      : linkVisualFromDraft(draft.icon, draft.mediaId, draft.hideFavicon);
  if (existing)
    Object.assign(existing, {
      name,
      url,
      visual,
    });
  else
    items.push({
      id: uid(),
      name,
      url,
      visual,
    });
  return true;
}
export function removePortalLink(source, id, keyboard) {
  dialog.close();
  const removed = removeListItem(() => linkEditorItems(source), id, 'Link');
  if (removed && keyboard)
    document.querySelector('#toast-undo').focus({
      preventScroll: true,
    });
  return removed;
}
/** @type {typeof import('../compat/runtime-contracts').createLinkEditorSession} */
export function createLinkEditorSession(source, id, renderer) {
  const items = linkEditorItems(source);
  const link = id ? items?.find((item) => item.id === id) : undefined;
  if (!items || (id && !link)) return;
  const restoreId = state.restoreId;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    source: {
      ...source,
    },
    editing: Boolean(link),
    customVisual: Boolean(link?.visual),
    initial: {
      name: link?.name ?? '',
      url: link?.url ?? 'https://',
      icon: link?.visual?.icon ?? '',
      mediaId: link?.visual?.mediaId ?? '',
      hideFavicon: link?.visual?.hideFavicon,
    },
    media: (state.media ?? []).map((photo, index) => ({
      value: photo.id,
      label: photo.title || `Photo ${index + 1}`,
    })),
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    link ? 'Edit link' : 'Add link',
    '',
    () => submit?.() ?? false,
    link ? 'Save changes' : 'Add link',
  );
  let active = true;
  const valid = () => active && dialog.open && state.restoreId === restoreId;
  const session = {
    opening,
    commit(draft) {
      if (!valid() || !commitPortalLink(opening.source, id, draft)) return false;
      active = false;
      return true;
    },
    remove(keyboard) {
      if (!valid() || !id || !linkEditorItems(opening.source)?.some((item) => item.id === id))
        return false;
      active = false;
      return removePortalLink(opening.source, id, keyboard);
    },
    close() {
      if (active) {
        active = false;
        dialog.close();
      }
    },
    invalidate() {
      active = false;
    },
  };
  submit = renderer.mount(
    {
      fields,
      secondary: document.querySelector('#edit-secondary-action'),
    },
    session,
  );
  if (replacing) fields.querySelector('input')?.focus();
  return session;
}
