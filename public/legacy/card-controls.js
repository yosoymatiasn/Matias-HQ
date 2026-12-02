// Source-bound commands retained while the native settings dialog migrates.
// React removes child nodes on unmount; retain opener identity independently of ancestry.
const reactCardSettingsOpeners = new WeakMap();
function findReactCardSettingsOpener(opener) {
  const source = reactCardSettingsOpeners.get(opener);
  return [...document.querySelectorAll('[data-react-header]')]
    .find(
      (header) =>
        header.dataset.owner === source.ownerId &&
        header.dataset.card === source.cardId &&
        header.dataset.pin === source.pinId,
    )
    ?.querySelector('.card-options');
}
function cardHeaderData(source, pinId) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!card || !['notes', 'links', 'reading'].includes(card.type)) return null;
  const pin = pinId && dashboardCardPin(source.ownerId, source.cardId);
  if (pinId && pin?.id !== pinId) return null;
  return {
    source: { ...source },
    title: card.title,
    label: portalCardLabel(card),
    kind: card.type,
    restoreId: state.restoreId,
    icon: card.type === 'links' ? card.visual?.icon : undefined,
    image: card.type === 'links' ? hqMediaAsset(card.visual?.mediaId)?.image : undefined,
    origin: pin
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
    if (header.dataset.owner === source.ownerId && header.dataset.card === source.cardId)
      header.closest('.panel')?.classList.toggle('untitled-note', card.type === 'notes' && !title);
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
