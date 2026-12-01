const cardGridLayouts = new WeakMap();
const gridSpacingOptions = {compact: 'Compact', standard: 'Standard', roomy: 'Roomy'};

function validGridSpacing(value) {
  return typeof value === 'string' && Object.hasOwn(gridSpacingOptions, value);
}

function gridSpacingFor(portalId, {gridSpacing, gridSpacingOverrides}) {
  return Object.hasOwn(gridSpacingOverrides ?? {}, portalId)
    ? gridSpacingOverrides[portalId]
    : gridSpacing ?? 'standard';
}

function previewGridSpacing(preferences) {
  let changed = false;
  for (const grid of document.querySelectorAll('.portal-grid[data-reorder-open-slots]')) {
    const spacing = gridSpacingFor(grid.dataset.reorderPortal, preferences);
    if (grid.dataset.gridSpacing === spacing) continue;
    grid.dataset.gridSpacing = spacing;
    changed = true;
  }
  if (changed) refreshPortalLayout();
}

function cardGridAttributes(portalId) {
  return `data-reorder-group data-reorder-layout="grid" data-reorder-open-slots data-reorder-portal="${esc(portalId)}" data-grid-spacing="${gridSpacingFor(portalId, state.preferences)}"`;
}

function cardGridItemAttributes(id, defaultColumn) {
  return `data-reorder-item="${esc(id)}" data-reorder-handle-only${defaultColumn ? ` data-card-default-column="${defaultColumn}"` : ''}`;
}

function validCardGridSlots(slots) {
  return slots === undefined || Boolean(slots && typeof slots === 'object' && !Array.isArray(slots) &&
    Object.entries(slots).every(([columns, positions]) => ['2', '4'].includes(columns) &&
      Array.isArray(positions) && positions.every(position => position &&
        typeof position.id === 'string' && position.id &&
        Number.isSafeInteger(position.row) && position.row >= 1 &&
        Number.isInteger(position.start) && position.start >= 0 && position.start < Number(columns)) &&
      new Set(positions.map(position => position.id)).size === positions.length));
}

function gridCardWidth(card, columns) {
  return card.wide ? columns : card.half ? 1 : 2;
}

function gridCardHeight(card, start) {
  return start >= 2 ? card.rightHeight ?? card.height : card.height;
}

function measureGridCardHeights(grid, elements, cards, columns) {
  grid.classList.add('card-grid-measuring');
  // The two desktop columns have different widths. Measure both before reserving slots.
  elements.forEach((element, index) => {
    element.style.gridColumn = `1 / span ${gridCardWidth(cards[index], columns)}`;
  });
  cards.forEach((card, index) => { card.height = elements[index].getBoundingClientRect().height; });
  if (columns === 4) {
    elements.forEach((element, index) => {
      if (!cards[index].wide) element.style.gridColumn = `3 / span ${gridCardWidth(cards[index], columns)}`;
    });
    cards.forEach((card, index) => {
      if (!card.wide) card.rightHeight = elements[index].getBoundingClientRect().height;
    });
  }
  elements.forEach(element => { element.style.gridColumn = ''; });
  grid.classList.remove('card-grid-measuring');
}

function gridCardPlacement(card, track, gutter, columns, row, start) {
  const width = gridCardWidth(card, columns);
  const span = Math.ceil((gridCardHeight(card, start) + gutter) / track);
  return {row, start, width, span, column: `${start + 1} / span ${width}`};
}

function gridCardsShareTracks(a, b) {
  return a.start < b.start + b.width && b.start < a.start + a.width;
}

function gridCardsOverlap(a, b) {
  return gridCardsShareTracks(a, b) && a.row < b.row + b.span && b.row < a.row + a.span;
}

function gridCardFits(placement, columns, occupied) {
  return placement.start >= 0 && placement.start % placement.width === 0 && placement.start + placement.width <= columns &&
    !occupied.some(other => gridCardsOverlap(placement, other));
}

function placeGridCards(cards, track, gutter, columns, slots, dashboardDefaults = false) {
  const placements = slots?.length ? placeFixedGridCards(cards, track, gutter, columns, slots)
    : dashboardDefaults && columns === 4 ? placeDefaultDashboardCards(cards, track, gutter, columns)
    : placeNaturalGridCards(cards, track, gutter, columns);
  return compactGridCards(cards, placements, track, gutter, columns);
}

function reserveGridPlacement(cards, placements, nextRow, placement) {
  const {row, start, width} = placement;
  const partnerStart = start ^ 1;
  const partnerIndex = width === 1 ? placements.findIndex(other =>
    other.width === 1 && other.start === partnerStart && other.row === row) : -1;
  const partner = placements[partnerIndex];
  if (partner && nextRow[partnerStart] === row + partner.span) {
    matchGridPair(cards, placements.length, placement, partnerIndex, partner);
    nextRow[partnerStart] = row + partner.span;
  }
  nextRow.fill(row + placement.span, start, start + width);
  placements.push(placement);
}

function matchGridPair(cards, index, placement, partnerIndex, partner) {
  if (cards[index].preserveHeight || cards[partnerIndex].preserveHeight) return;
  const height = gridCardHeight(cards[index], placement.start);
  const partnerHeight = gridCardHeight(cards[partnerIndex], partner.start);
  if (height < partnerHeight) placement.matchedHeight = partnerHeight;
  if (partnerHeight < height) partner.matchedHeight = height;
  placement.span = partner.span = Math.max(placement.span, partner.span);
}

function placeNaturalGridCards(cards, track, gutter, columns) {
  const nextRow = Array(columns).fill(1);
  const placements = [];
  let lastRow = 1;
  let lastColumn = -1;

  function positionFor(width) {
    let best = {row: Infinity, start: 0};
    for (let start = 0; start + width <= columns; start += width) {
      const row = Math.max(lastRow + Number(start < lastColumn), ...nextRow.slice(start, start + width));
      if (row < best.row) best = {row, start};
    }
    return best;
  }

  for (const card of cards) {
    const width = gridCardWidth(card, columns);
    const {row, start} = positionFor(width);
    const placement = gridCardPlacement(card, track, gutter, columns, row, start);
    reserveGridPlacement(cards, placements, nextRow, placement);
    lastRow = row;
    lastColumn = start;
  }
  return placements;
}

function placeDefaultDashboardCards(cards, track, gutter, columns) {
  const nextRow = Array(columns).fill(1);
  const placements = [];
  for (const card of cards) {
    const width = gridCardWidth(card, columns);
    const first = width === columns || card.defaultColumn !== 'right' ? 0 : 2;
    const last = width === columns ? 0 : first + 2 - width;
    let best;
    for (let start = first; start <= last; start += width) {
      const row = Math.max(...nextRow.slice(start, start + width));
      if (!best || row < best.row) best = gridCardPlacement(card, track, gutter, columns, row, start);
    }
    reserveGridPlacement(cards, placements, nextRow, best);
  }
  return placements;
}

function nearestGridPlacement(card, track, gutter, columns, occupied, wanted) {
  const width = gridCardWidth(card, columns);
  let best;
  let bestDistance = Infinity;
  for (let start = 0; start + width <= columns; start += width) {
    const placement = gridCardPlacement(card, track, gutter, columns, 1, start);
    const blockers = occupied.filter(other => gridCardsShareTracks(placement, other)).sort((a, b) => a.row - b.row);
    let firstRow = 1;
    for (const blocker of [...blockers, {row: Infinity, span: 0}]) {
      const lastRow = blocker.row - placement.span;
      if (firstRow <= lastRow) {
        const row = Math.max(firstRow, Math.min(lastRow, wanted?.row ?? 1));
        const distance = wanted ? Math.abs(row - wanted.row) * track + Math.abs(start - wanted.start) * 160 : row;
        if (distance < bestDistance) {
          best = {...placement, row};
          bestDistance = distance;
        }
      }
      firstRow = Math.max(firstRow, blocker.row + blocker.span);
    }
  }
  return best;
}

function placeFixedGridCards(cards, track, gutter, columns, slots) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const fixed = new Map();
  const wanted = new Map(slots.map(position => [position.id, position]));
  const occupied = [];

  for (const {id, row, start} of slots) {
    const card = byId.get(id);
    if (!card) continue;
    const width = gridCardWidth(card, columns);
    const alignedStart = Math.floor(start / width) * width;
    const placement = gridCardPlacement(card, track, gutter, columns, row, alignedStart);
    // Saved rows set order even when a new gap or card height changes the geometry.
    // Scheduled cards give existing occupants priority when they return.
    if (card.scheduled && !gridCardFits(placement, columns, occupied)) continue;
    fixed.set(id, placement);
    occupied.push(placement);
  }

  const placements = cards.map(card => {
    if (fixed.has(card.id)) return fixed.get(card.id);
    const best = nearestGridPlacement(card, track, gutter, columns, occupied, wanted.get(card.id));
    occupied.push(best);
    return best;
  });

  return placements;
}

function compactGridCards(cards, placements, track, gutter, columns) {
  // Each horizontal lane keeps the intended order. A spanning card waits for every lane it crosses.
  const lanes = Array.from({length: columns}, () => []);
  const ordered = gridReadingOrder(placements);
  ordered.forEach(({placement, index}, rank) => {
    const {start, width} = placement;
    const card = {index, rank, start, width};
    for (let lane = start; lane < start + width; lane++) lanes[lane].push(card);
  });
  const offsets = Array(columns).fill(0);
  const nextRow = Array(columns).fill(1);
  const compacted = [];

  function reserve(card, placement) {
    compacted[card.index] = placement;
    for (let lane = card.start; lane < card.start + card.width; lane++) {
      offsets[lane]++;
      nextRow[lane] = placement.row + placement.span;
    }
  }

  for (let remaining = cards.length; remaining > 0; remaining--) {
    const heads = lanes.map((lane, index) => lane[offsets[index]]);
    let selected;
    let firstRow = Infinity;
    for (const card of new Set(heads)) {
      if (!card) continue;
      const end = card.start + card.width;
      if (!heads.slice(card.start, end).every(head => head === card)) continue;
      const row = Math.max(...nextRow.slice(card.start, end));
      if (row < firstRow || (row === firstRow && card.rank < selected.rank)) {
        selected = card;
        firstRow = row;
      }
    }
    const placement = gridCardPlacement(cards[selected.index], track, gutter, columns, firstRow, selected.start);
    const partnerStart = selected.start ^ 1;
    const partner = selected.width === 1 ? heads[partnerStart] : undefined;
    if (partner?.width === 1 && nextRow[partnerStart] === firstRow) {
      const paired = gridCardPlacement(cards[partner.index], track, gutter, columns, firstRow, partnerStart);
      matchGridPair(cards, selected.index, placement, partner.index, paired);
      reserve(partner, paired);
      remaining--;
    }
    reserve(selected, placement);
  }
  return compacted;
}

function sameGridSlot(a, b) {
  return a.row === b.row && a.start === b.start;
}

function gridReadingOrder(placements) {
  return placements.map((placement, index) => ({placement, index}))
    .sort((a, b) => a.placement.row - b.placement.row || a.placement.start - b.placement.start);
}

function gridOpenSlot(layout, index, start, pointerRow) {
  const {cards, placements, track, gutter, columns} = layout;
  const candidate = gridCardPlacement(cards[index], track, gutter, columns, 1, start);
  for (const other of placements) {
    if (!gridCardsShareTracks(candidate, other)) continue;
    const end = other.row + other.span;
    if (other.row <= pointerRow && pointerRow < end) return;
    if (end <= pointerRow) candidate.row = Math.max(candidate.row, end);
  }
  return gridCardFits(candidate, columns, []) ? candidate : undefined;
}

function gridCardSwap(layout, source, target) {
  if (source === target || source < 0 || target < 0) return;
  const {cards, placements, track, gutter, columns} = layout;
  const occupied = placements.filter((_, index) => index !== source && index !== target);
  const from = placements[source];
  const to = placements[target];
  const moved = gridCardPlacement(cards[source], track, gutter, columns, to.row, to.start);
  const replaced = gridCardPlacement(cards[target], track, gutter, columns, from.row, from.start);
  if (gridCardFits(moved, columns, occupied) && gridCardFits(replaced, columns, [...occupied, moved])) {
    return [moved, replaced];
  }
}

function reflowGridDrop(layout, source, target, edge) {
  const {cards, placements, track, gutter, columns} = layout;
  const anchor = placements[target];
  const width = gridCardWidth(cards[source], columns);
  const start = Math.floor(anchor.start / width) * width;
  const row = edge === 'after' ? anchor.row + anchor.span : anchor.row;
  const inserted = gridCardPlacement(cards[source], track, gutter, columns, row, start);
  return placeAndPushGridCards(placements, columns, source, inserted);
}

function placeAndPushGridCards(placements, columns, source, inserted) {
  const next = [...placements];
  next[source] = inserted;

  // Keep each card in its lane and push down only when an earlier card blocks it.
  const nextRow = Array(columns).fill(1);
  for (const {placement, index} of gridReadingOrder(placements)) {
    if (index === source) continue;
    const end = placement.start + placement.width;
    const candidate = {...placement, row: Math.max(placement.row, ...nextRow.slice(placement.start, end))};
    if (gridCardsOverlap(candidate, inserted)) candidate.row = inserted.row + inserted.span;
    next[index] = candidate;
    nextRow.fill(candidate.row + candidate.span, candidate.start, end);
  }
  return next;
}

function findCardGridDrop(item, group, hovered, x, y) {
  const layout = cardGridLayouts.get(group);
  if (!layout) return;
  const {cards, track, columns} = layout;
  const index = cards.findIndex(card => card.id === item.dataset.reorderItem);
  if (index < 0) return;
  if (hovered) {
    const target = cards.findIndex(card => card.id === hovered.dataset.reorderItem);
    if (target < 0 || target === index) return;
    const bounds = hovered.getBoundingClientRect();
    const fraction = (y - bounds.top) / bounds.height;
    const inCenter = fraction >= .25 && fraction <= .75;
    const edge = inCenter && gridCardSwap(layout, index, target) ? 'swap' : fraction < .5 ? 'before' : 'after';
    return {target: hovered, edge};
  }

  const bounds = group.getBoundingClientRect();
  if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return;
  const styles = getComputedStyle(group);
  const widths = styles.gridTemplateColumns.split(/\s+/).map(parseFloat);
  const gap = parseFloat(styles.columnGap) || 0;
  const width = gridCardWidth(cards[index], columns);
  const relativeX = x - bounds.left;
  const pointerRow = Math.floor((y - bounds.top) / track) + 1;
  let left = 0;
  for (let start = 0; start + width <= columns; start += width) {
    const pixels = widths.slice(start, start + width).reduce((sum, size) => sum + size, gap * (width - 1));
    if (relativeX >= left && relativeX < left + pixels) {
      const placement = gridOpenSlot(layout, index, start, pointerRow);
      if (!placement) return;
      const {placements, gutter} = layout;
      const pushed = placeAndPushGridCards(placements, columns, index, placement);
      const result = compactGridCards(cards, pushed, track, gutter, columns);
      if (result.every((actual, i) => sameGridSlot(actual, placements[i]))) return;
      const actual = result[index];
      const top = (actual.row - 1) * track;
      let guide = group.querySelector('.card-grid-slot-guide');
      if (!guide) {
        guide = document.createElement('div');
        guide.className = 'card-grid-slot-guide';
        guide.setAttribute('aria-hidden', 'true');
        group.append(guide);
      }
      guide.dataset.reorderSlot = `${placement.row}:${placement.start}`;
      guide.style.left = `${left}px`;
      guide.style.top = `${top}px`;
      guide.style.width = `${pixels}px`;
      guide.style.height = `${Math.min(actual.matchedHeight ?? gridCardHeight(cards[index], start), bounds.height - top)}px`;
      const occupied = placements.filter((_, position) => position !== index);
      return {target: guide, edge: gridCardFits(placement, columns, occupied) ? 'append' : 'make-room'};
    }
    left += pixels + gap;
  }
}

function cardGridOwner(portalId) {
  return portalId === NYC_ROUTE ? state.nycLayout : portalById(portalId);
}

function gridSlotSnapshot(cards, placements, previous = [], moved = []) {
  const active = new Map(cards.map((card, index) => [card.id, {card, placement: placements[index]}]));
  // A hidden card or a displaced routine keeps its preferred slot behind the visible occupants.
  const deferred = previous.filter(({id, row, start}) => {
    const current = active.get(id);
    return !current || (current.card.scheduled && !moved.includes(id) &&
      (row !== current.placement.row || start !== current.placement.start));
  });
  const deferredIds = new Set(deferred.map(({id}) => id));
  const visible = cards.flatMap(({id}, index) => deferredIds.has(id) ? [] :
    [{id, row: placements[index].row, start: placements[index].start}]);
  return [...visible, ...deferred];
}

function moveCardGridItem(sourceId, targetId, group, {slot, edge}) {
  const layout = cardGridLayouts.get(group);
  if (!layout) return;
  const {cards, placements, columns} = layout;
  const source = cards.findIndex(card => card.id === sourceId);
  if (source < 0) return;
  const target = cards.findIndex(card => card.id === targetId);
  let next = [...placements];
  if (slot) {
    const [row, start] = slot.split(':').map(Number);
    const destination = gridOpenSlot(layout, source, start, row);
    if (destination?.row !== row) return;
    next = placeAndPushGridCards(placements, columns, source, destination);
  } else if (edge === 'swap') {
    const swapped = gridCardSwap(layout, source, target);
    if (!swapped) return;
    [next[source], next[target]] = swapped;
  } else if (target >= 0 && target !== source && (edge === 'before' || edge === 'after')) {
    next = reflowGridDrop(layout, source, target, edge);
  } else {
    return;
  }
  next = compactGridCards(cards, next, layout.track, layout.gutter, columns);
  const moved = next.flatMap((placement, index) =>
    sameGridSlot(placement, placements[index]) ? [] : [cards[index].id]);
  if (!moved.length) return;
  const portalId = group.dataset.reorderPortal;
  const owner = portalId === NYC_ROUTE ? (state.nycLayout ??= {}) : cardGridOwner(portalId);
  if (!owner) return;
  owner.slots ??= {};
  owner.slots[columns] = gridSlotSnapshot(cards, next, layout.slots ?? owner.slots[columns], moved);
  save();
  render();
  document.querySelector('#list-order-status').textContent = `${cards[source].label ?? 'Card'} moved`;
}

function removeCardGridSlot(owner, id) {
  for (const columns of Object.keys(owner?.slots ?? {})) {
    owner.slots[columns] = owner.slots[columns].filter(position => position.id !== id);
  }
}

let portalLayoutObserver;

function halfCardFits(columnWidth, gap, minimum) {
  return (columnWidth - gap) / 2 >= minimum;
}

function refreshPortalLayout() {
  portalLayoutObserver?.disconnect();
  if (typeof ResizeObserver === 'undefined') return;
  const grids = [...document.querySelectorAll('.portal-grid[data-reorder-open-slots]')].map(grid => ({
    grid, elements: [...grid.children].filter(child => child.matches('.panel[data-reorder-item]')),
  }));
  if (!grids.length) {
    syncLiveCardWidthNote?.();
    return;
  }

  function measureGrid({grid, elements}) {
    if (!grid.isConnected || !grid.clientWidth) return;
    const styles = getComputedStyle(grid);
    const gap = parseFloat(styles.columnGap) || 0;
    const desktop = dashboardColumns.matches;
    const columns = desktop ? 4 : 2;
    const ratio = parseFloat(styles.getPropertyValue('--portal-left-track')) || 1;
    const columnWidth = desktop
      ? ((grid.clientWidth - 3 * gap) * Math.min(1, ratio)) / (1 + ratio) + gap
      : grid.clientWidth;
    grid.classList.add('portal-masonry');
    const visible = elements.filter(card => !card.hidden);
    for (const element of visible) {
      if (element.dataset.cardWidth !== 'half') continue;
      const minimum = parseFloat(getComputedStyle(element).getPropertyValue('--card-half-min'));
      element.toggleAttribute('data-card-half', halfCardFits(columnWidth, gap, minimum));
    }
    const track = parseFloat(styles.getPropertyValue('--portal-track'));
    const gutter = gap;
    const cards = visible.map(element => ({
      id: element.dataset.reorderItem,
      label: element.querySelector('h2')?.textContent.trim() || undefined,
      wide: element.matches('.reading-rotation--wide, .profile-photos'),
      half: element.hasAttribute('data-card-half'),
      preserveHeight: element.classList.contains('single-photo-card'),
      defaultColumn: element.dataset.cardDefaultColumn,
      scheduled: element.hasAttribute('data-dashboard-routine'),
    }));
    measureGridCardHeights(grid, visible, cards, columns);
    const portalId = grid.dataset.reorderPortal;
    const owner = cardGridOwner(portalId);
    const dashboard = portalId === DASHBOARD_PORTAL_ID;
    const previous = cardGridLayouts.get(grid);
    let transientSlots = previous?.columns === columns ? previous.transientSlots : undefined;
    if (dashboard && previous?.columns === columns &&
        (previous.cards.length !== cards.length || cards.some((card, i) => card.id !== previous.cards[i]?.id))) {
      transientSlots = dashboardVisibilitySlots(previous, cards);
    }
    const slots = transientSlots ?? owner?.slots?.[columns];
    const placements = placeGridCards(cards, track, gutter, columns, slots, dashboard);
    cardGridLayouts.set(grid, {cards, placements, track, gutter, columns, slots, transientSlots});
    placements.forEach(({row, span, column, matchedHeight}, index) => {
      const element = visible[index];
      element.toggleAttribute('data-card-height-matched', matchedHeight !== undefined);
      const style = element.style;
      for (const [key, value] of Object.entries({
        '--portal-card-row': String(row),
        '--portal-card-span': String(span),
        '--portal-card-column': column,
        '--portal-card-match-height': matchedHeight === undefined ? '' : `${matchedHeight}px`,
      })) {
        if (style.getPropertyValue(key) !== value) style.setProperty(key, value);
      }
    });
  }

  const measure = () => {
    grids.forEach(measureGrid);
    syncLiveCardWidthNote?.();
  };
  portalLayoutObserver = new ResizeObserver(measure);
  measure();
  for (const layout of grids) {
    portalLayoutObserver.observe(layout.grid);
    for (const card of layout.elements) portalLayoutObserver.observe(card);
  }
}
