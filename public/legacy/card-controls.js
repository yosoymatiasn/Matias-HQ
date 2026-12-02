// Source-bound commands shared by React headers and the retained native editors.
const reactHeaderCardTypes = new Set([
  'notes',
  'links',
  'reading',
  'tasks',
  'routine',
  'photos',
  'upcoming',
  'music-favorites',
]);
// React removes child nodes on unmount; retain opener identity independently of ancestry.
const reactCardSettingsOpeners = new WeakMap();
function findReactCardSettingsOpener(opener) {
  const source = reactCardSettingsOpeners.get(opener);
  return [...document.querySelectorAll('[data-react-header]')]
    .find(
      (header) =>
        header.dataset.owner === source.ownerId &&
        header.dataset.card === source.cardId &&
        header.dataset.pin === source.pinId &&
        (header.dataset.headerVariant ?? 'standard') === (source.variant ?? 'standard'),
    )
    ?.querySelector(
      source.variant === 'scheduled-routine' ? '[data-edit="dashboard-routine"]' : '.card-options',
    );
}
function cardHeaderData(source, pinId, variant = 'standard') {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!card || !reactHeaderCardTypes.has(card.type)) return null;
  const pin = pinId && dashboardCardPin(source.ownerId, source.cardId);
  if (pinId && pin?.id !== pinId) return null;
  if (
    variant === 'scheduled-routine' &&
    (card.type !== 'routine' || pinId || !state.areas.includes(owner))
  )
    return null;
  const items = card.type === 'photos' ? portalCardItems(owner, card) : undefined;
  const addPhotoLabel =
    items?.length && (card.appearance !== 'compact' || galleryHasSinglePreview(items))
      ? profileItemName(card)
      : undefined;
  return {
    source: { ...source },
    variant,
    progress: card.type === 'tasks' ? taskCardProgress(owner, source.ownerId, card) : '',
    addPhotoLabel,
    title: card.title,
    label: portalCardLabel(card),
    kind: card.type,
    restoreId: state.restoreId,
    icon: card.type === 'links' ? card.visual?.icon : undefined,
    image: card.type === 'links' ? hqMediaAsset(card.visual?.mediaId)?.image : undefined,
    origin:
      pin || variant === 'scheduled-routine'
        ? { label: owner.name, href: portalTabURL(source.ownerId, tabForCard(owner, card)?.id) }
        : undefined,
  };
}

function renameSourceCard(source, text, restoreId) {
  if (restoreId !== state.restoreId) return;
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!card) return;
  const title = text.replace(/[\r\n]+/g, ' ').trim();
  if (card.title === title) return;
  card.title = title;
  // The outer panel still belongs to legacy layout; React owns the header/body.
  for (const header of document.querySelectorAll('[data-react-header]')) {
    if (header.dataset.owner !== source.ownerId || header.dataset.card !== source.cardId) continue;
    const panel = header.closest('.panel');
    panel?.classList.toggle('untitled-note', card.type === 'notes' && !title);
    // Gallery bodies are still vanilla; their empty-state Add control shares the source title.
    const add = panel?.querySelector('[data-card-item-label]');
    if (add && !add.closest('[data-react-owned]'))
      add.setAttribute(
        'aria-label',
        `Add ${add.dataset.cardItemLabel} to ${portalCardLabel(card)}`,
      );
  }
  save();
}

function openSourceCardSettings(source, pinId, opener) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  const pin = pinId ? dashboardCardPin(source.ownerId, source.cardId) : undefined;
  if (!card || (pinId && pin?.id !== pinId)) return;
  if (opener) reactCardSettingsOpeners.set(opener, { ...source, pinId });
  return editPortalCard(owner, card, source.ownerId, pin, opener);
}

function openSourceCardPhoto(source, pinId) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (
    card?.type !== 'photos' ||
    (pinId && dashboardCardPin(source.ownerId, source.cardId)?.id !== pinId)
  )
    return;
  const photoOwner = card.sharedPhotoId ? personalPhotoPortal() : owner;
  const photoCard = card.sharedPhotoId
    ? photoOwner?.cards.find((item) => item.type === 'photos' && item.id === card.sharedPhotoId)
    : card;
  if (!photoCard) return;
  editProfileItem(card.sharedPhotoId ? photoOwner.id : source.ownerId, photoCard, undefined, card);
}

function openSourceRoutineSchedule(source, opener) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!state.areas.includes(owner) || card?.type !== 'routine') return;
  if (opener) reactCardSettingsOpeners.set(opener, { ...source, variant: 'scheduled-routine' });
  editDashboardRoutine(source.ownerId, source.cardId, opener);
}
