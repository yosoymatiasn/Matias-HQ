// Temporary source-bound adapter. React owns form DOM; liveCardEditor owns writes/undo.
function createCardSettingsSession(source, pinId, opener) {
  const ownerId = source.ownerId;
  const owner = portalById(ownerId);
  const card = owner?.cards.find((item) => item.id === source.cardId);
  const pin = pinId ? dashboardCardPin(ownerId, source.cardId) : undefined;
  if (
    !card ||
    !['notes', 'links', 'reading', 'tasks', 'music-favorites'].includes(card.type) ||
    (pinId && pin?.id !== pinId)
  )
    return null;
  const restoreId = state.restoreId;
  const currentCard = () =>
    state.restoreId === restoreId
      ? portalById(ownerId)?.cards.find((item) => item.id === source.cardId)
      : undefined;
  const dashboard = ownerId === DASHBOARD_PORTAL_ID;
  const canMove = canMoveCardToArea(owner, ownerId, card);
  const tabs = isPersonPortal(owner) ? [] : portalCardTabs(owner);
  const pinSource = { areaId: ownerId, cardId: card.id };
  const canPin = state.areas.includes(owner);
  const options = (items, label) =>
    Object.freeze(
      items.map((item, index) => Object.freeze({ value: item.id, label: label(item, index) })),
    );
  const initial = Object.freeze({
    kind: card.type,
    title: card.title,
    compactAvailable: supportsCompactCard(card),
    widthOptions: Object.freeze(
      supportsCardWidth(card)
        ? Object.entries({ ...cardWidths, ...(canSpanColumns(card) ? { wide: 'Wide' } : {}) }).map(
            ([value, label]) => Object.freeze({ value, label }),
          )
        : [],
    ),
    compact: card.appearance === 'compact',
    addLink: card.type === 'links' && Boolean(portalCardItems(owner, card)?.length),
    width:
      card.type === 'reading' && ownerId === 'spanish' && card.id === 'reading' && !card.width
        ? 'wide'
        : portalCardWidth(card),
    tint: card.tint ?? 'neutral',
    layout: card.linkLayout ?? 'list',
    tab: tabForCard(owner, card)?.id ?? '',
    icon: card.visual?.icon ?? '',
    mediaId: card.visual?.mediaId ?? '',
    customVisual: Boolean(card.visual),
    canPin,
    pinned: canPin && Boolean(dashboardCardPin(ownerId, card.id)),
    canRemove: !pin,
    readingLabel: readingCopy[readingLocale(ownerId)].manage,
    colors: Object.freeze(
      Object.entries(portalCardTints).map(([value, label]) => Object.freeze({ value, label })),
    ),
    tabs: options(tabs, (tab) => tab.title),
    destinations: options(
      canMove ? state.areas.filter((area) => area !== owner) : [],
      (area) => area.name,
    ),
    media: options(state.media ?? [], (photo, index) => photo.title || `Photo ${index + 1}`),
  });
  const { editor, apply, isCurrent } = liveCardEditor('Card settings', '', currentCard, {
    opener,
    pinSource,
  });
  const activeCard = () => (isCurrent() ? currentCard() : undefined);
  let widthNote = '';
  const listeners = new Set();
  syncLiveCardWidthNote = () => {
    const panel = findCardSettingsOpener(opener)?.closest('.panel');
    const layout = cardGridLayouts.get(panel?.closest(gridSelector));
    const next =
      layout && panel.dataset.cardWidth === 'half' && !panel.hasAttribute('data-card-half')
        ? 'Uses full width here. Half takes effect when there’s more room.'
        : layout?.columns === 2 && canSpanColumns(card) && panel.dataset.cardWidth !== 'half'
          ? 'Full and Wide use the same width here.'
          : '';
    if (next === widthNote) return;
    widthNote = next;
    for (const listener of listeners) listener();
  };
  syncLiveCardWidthNote();
  const session = {
    initial,
    change(name, value) {
      const current = activeCard();
      if (!current) return;
      if (name === 'cardView' && supportsCompactCard(current) && (!value || value === 'compact'))
        apply({ appearance: value || undefined });
      else if (name === 'compactCardTitle' && supportsCompactCard(current))
        apply({ title: value.trim() });
      else if (name === 'cardTint' && Object.hasOwn(portalCardTints, value)) apply({ tint: value });
      else if (
        name === 'cardWidth' &&
        validCardWidth(current, value) &&
        value !== portalCardWidth(current)
      ) {
        retainCardGridIntent(findCardSettingsOpener(opener)?.closest('.panel'));
        apply({ width: value });
      } else if (name === 'linkLayout' && current.type === 'links' && validLinkLayout(value))
        apply({ linkLayout: value });
      else if (
        name === 'cardTab' &&
        portalCardTabs(portalById(ownerId)).some((tab) => tab.id === value)
      )
        apply({ tabId: value });
    },
    changeVisual(icon, mediaId) {
      const current = activeCard();
      if (current?.type !== 'links') return;
      apply({
        visual: readLinkVisual(
          { linkIcon: { value: icon }, linkMedia: { value: mediaId } },
          current.visual,
        ),
      });
    },
    setPinned(pinned) {
      if (!activeCard() || !canPin || !dashboardPinSource(pinSource)) return;
      if (pinned !== Boolean(dashboardCardPin(ownerId, card.id)))
        apply({}, pinned ? { id: uid(), type: 'pinned', ...pinSource } : null);
      if (pin && !pinned) dialog.close();
    },
    move(destination) {
      if (!activeCard()) return;
      moveCardFromSettings(ownerId, card.id, destination, pinId, opener);
    },
    async remove() {
      if (!activeCard() || pin) return;
      if (!(await confirmHqAction(`Remove “${portalCardLabel(activeCard())}” and its contents?`)))
        return;
      // Confirmation is asynchronous: never remove from a restored/replaced session.
      const current = activeCard();
      const owner = portalById(ownerId);
      if (!current || !owner) return;
      if (Object.hasOwn(legacyCardTypes, card.id)) owner[card.id] = card.type === 'notes' ? '' : [];
      owner.cards = owner.cards.filter((item) => item.id !== card.id);
      removeCardGridSlot(owner, dashboard ? dashboardGridCardId(card.id) : card.id);
      save();
      dialog.close();
      render();
    },
    addLink() {
      if (activeCard()?.type === 'links') editPortalLink(ownerId, card.id);
    },
    manageReadings() {
      const current = activeCard();
      if (current?.type === 'reading') editReadingPool(ownerId, current);
    },
    close() {
      if (!isCurrent()) return;
      dialog.close();
      finishLiveCardSettings?.();
    },
    subscribeWidth(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getWidthNote: () => widthNote,
  };
  return {
    session,
    hosts: {
      fields: editor,
      heading: document.querySelector('#edit-heading-action'),
      secondary: document.querySelector('#edit-secondary-action'),
    },
  };
}
