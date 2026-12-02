// Shared native link editor. Both React and vanilla callers supply the source explicitly.
function editPortalLink(portalId, cardId, id) {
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
      const items = collection('link', portalId, card.id);
      const existing = id ? items?.find((item) => item.id === id) : undefined;
      if (!items || (id && !existing)) return false;
      const url = fields.url.value.trim();
      const name = fields.name.value.trim();
      if (!safePortalLink(url) || !name) {
        toast('Enter a name and a web or Obsidian note address.');
        return false;
      }
      const visual = readLinkVisual(fields, existing?.visual);
      if (existing) Object.assign(existing, { name, url, visual });
      else items.push({ id: uid(), name, url, visual });
    },
    link ? 'Save changes' : 'Add link',
    {
      secondaryAction: link
        ? '<button type="button" class="text-button item-remove-action" data-delete-link>Delete link</button>'
        : '',
    },
  );
  dialog.querySelector('[data-delete-link]')?.addEventListener('click', (event) => {
    dialog.close();
    if (
      removeListItem(() => collection('link', portalId, card.id), id, 'Link') &&
      event.detail === 0
    ) {
      document.querySelector('#toast-undo').focus({ preventScroll: true });
    }
  });
  return editor;
}
