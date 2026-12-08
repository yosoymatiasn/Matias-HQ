import { save, state } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { NYC_ROUTE } from './nyc.js';
import { DASHBOARD_PORTAL_ID, portalById, syncLiveCardWidthNote } from './portal-cards.js';
export let cardGridLayouts;
const boardReadingOrders = new WeakMap();
export const gridSpacingOptions = {
  compact: 'Compact',
  standard: 'Standard',
  roomy: 'Roomy',
};
export const gridSelector = '.portal-grid[data-reorder-open-slots]';
export let activeCardGridDrags;
export function validGridSpacing(value) {
  return typeof value === 'string' && Object.hasOwn(gridSpacingOptions, value);
}
export function gridSpacingFor(portalId, { gridSpacing, gridSpacingOverrides }) {
  return Object.hasOwn(gridSpacingOverrides ?? {}, portalId)
    ? gridSpacingOverrides[portalId]
    : (gridSpacing ?? 'standard');
}
export function previewGridSpacing(preferences) {
  let changed = false;
  for (const grid of document.querySelectorAll(gridSelector)) {
    const spacing = gridSpacingFor(grid.dataset.reorderPortal, preferences);
    if (grid.dataset.gridSpacing === spacing) continue;
    grid.dataset.gridSpacing = spacing;
    changed = true;
  }
  if (changed) refreshPortalLayout();
}
export function cardGridAttributes(portalId) {
  return `data-reorder-group data-reorder-layout="grid" data-reorder-open-slots data-reorder-portal="${esc(portalId)}" data-grid-spacing="${gridSpacingFor(portalId, state.preferences)}"`;
}
export function cardGridItemAttributes(id, defaultColumn) {
  return `data-reorder-item="${esc(id)}" data-reorder-handle-only${defaultColumn ? ` data-card-default-column="${defaultColumn}"` : ''}`;
}
export function cardGridGripMarkup() {
  return '<span class="card-grid-grip" data-reorder-handle data-card-grid-grip aria-hidden="true"></span>';
}
export function validCardGridSlots(slots) {
  return (
    slots === undefined ||
    Boolean(
      slots &&
      typeof slots === 'object' &&
      !Array.isArray(slots) &&
      Object.entries(slots).every(
        ([columns, positions]) =>
          ['2', '4'].includes(columns) &&
          Array.isArray(positions) &&
          positions.every(
            (position) =>
              position &&
              typeof position.id === 'string' &&
              position.id &&
              Number.isSafeInteger(position.row) &&
              position.row >= 1 &&
              Number.isInteger(position.start) &&
              position.start >= 0 &&
              position.start < Number(columns),
          ) &&
          new Set(positions.map((position) => position.id)).size === positions.length,
      ),
    )
  );
}
export function gridCardWidth(card, columns) {
  return card.wide ? columns : card.half ? 1 : 2;
}
export function gridCardHeight(card, start) {
  return start >= 2 ? (card.rightHeight ?? card.height) : card.height;
}
export function measureGridCardHeights(elements, cards, columns) {
  // The two desktop columns have different widths. Measure both before reserving slots.
  elements.forEach((element, index) => {
    element.style.gridColumn = `1 / span ${gridCardWidth(cards[index], columns)}`;
  });
  cards.forEach((card, index) => {
    card.height = elements[index].getBoundingClientRect().height;
  });
  if (columns === 4) {
    elements.forEach((element, index) => {
      if (!cards[index].wide)
        element.style.gridColumn = `3 / span ${gridCardWidth(cards[index], columns)}`;
    });
    cards.forEach((card, index) => {
      if (!card.wide) card.rightHeight = elements[index].getBoundingClientRect().height;
    });
  }
  elements.forEach((element) => {
    element.style.gridColumn = '';
  });
}
export function gridCardPlacement(card, track, gutter, columns, row, start) {
  const width = gridCardWidth(card, columns);
  const span = Math.ceil((gridCardHeight(card, start) + gutter) / track);
  return {
    row,
    start,
    width,
    span,
    column: `${start + 1} / span ${width}`,
  };
}
export function gridCardsShareTracks(a, b) {
  return a.start < b.start + b.width && b.start < a.start + a.width;
}
export function gridCardsOverlap(a, b) {
  return gridCardsShareTracks(a, b) && a.row < b.row + b.span && b.row < a.row + a.span;
}
export function gridCardFits(placement, columns, occupied) {
  return (
    placement.start >= 0 &&
    placement.start % placement.width === 0 &&
    placement.start + placement.width <= columns &&
    !occupied.some((other) => gridCardsOverlap(placement, other))
  );
}
export function placeGridCards(cards, track, gutter, columns, slots, dashboardDefaults = false) {
  const intent = gridIntent(cards, columns, slots, dashboardDefaults);
  const positions = placeFixedGridCards(cards, track, gutter, columns, intent);
  return compactGridCards(cards, positions, track, gutter, columns);
}

// Assign default slots using card spans alone. Content height belongs to the render pass.
export function defaultGridSlots(cards, columns, dashboard = false) {
  const nextRow = Array(columns).fill(1);
  let lastRow = 1;
  let lastColumn = -1;
  return cards.map((card) => {
    const width = gridCardWidth(card, columns);
    const useDashboardColumn = dashboard && columns === 4 && width < columns;
    const first = useDashboardColumn && card.defaultColumn === 'right' ? 2 : 0;
    const limit = useDashboardColumn ? first + 2 : columns;
    let bestRow = Infinity;
    let bestStart = first;
    for (let start = first; start + width <= limit; start += width) {
      const minimumRow = dashboard ? 1 : lastRow + Number(start < lastColumn);
      const row = Math.max(minimumRow, ...nextRow.slice(start, start + width));
      if (row < bestRow) {
        bestRow = row;
        bestStart = start;
      }
    }
    nextRow.fill(bestRow + 1, bestStart, bestStart + width);
    lastRow = bestRow;
    lastColumn = bestStart;
    return {
      id: card.id,
      row: bestRow,
      start: bestStart,
    };
  });
}
export function gridIntent(cards, columns, saved = [], dashboard = false) {
  const ids = new Set(cards.map((card) => card.id));
  const known = saved.filter((slot) => ids.has(slot.id));
  const knownIds = new Set(known.map((slot) => slot.id));
  const rows = [...new Set(known.map((slot) => slot.row))].sort((a, b) => a - b);
  const ranks = new Map(rows.map((row, index) => [row, index + 1]));
  const added = defaultGridSlots(
    cards.filter((card) => !knownIds.has(card.id)),
    columns,
    dashboard,
  );
  return [
    ...known.map((slot) => ({
      ...slot,
      row: ranks.get(slot.row),
    })),
    ...added.map((slot) => ({
      ...slot,
      row: rows.length + slot.row,
    })),
  ];
}
export function placeFixedGridCards(cards, track, gutter, columns, slots) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const fixed = new Map();
  const occupied = new Map();
  for (const { id, row, start } of slots) {
    const card = byId.get(id);
    if (!card) continue;
    const width = gridCardWidth(card, columns);
    const alignedStart = Math.floor(start / width) * width;
    const placement = gridCardPlacement(card, track, gutter, columns, row, alignedStart);
    placement.anchorStart = start;
    // Saved rows set order even when a new gap or card height changes the geometry.
    // Scheduled cards give existing occupants priority when they return.
    const peers = occupied.get(row) ?? [];
    if (card.scheduled && !gridCardFits(placement, columns, peers)) {
      placement.row = row + 0.5;
    } else {
      peers.push(placement);
      occupied.set(row, peers);
    }
    fixed.set(id, placement);
  }
  return cards.map((card) => fixed.get(card.id));
}
export function compactGridCards(cards, placements, track, gutter, columns) {
  if (columns === 2) return stackGridCards(cards, placements, track, gutter);
  // Each horizontal lane keeps the intended order. A spanning card waits for every lane it crosses.
  const lanes = Array.from(
    {
      length: columns,
    },
    () => [],
  );
  const ordered = gridReadingOrder(placements);
  ordered.forEach(({ placement, index }, rank) => {
    const { start, width } = placement;
    const card = {
      index,
      rank,
      start,
      width,
    };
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
      if (!heads.slice(card.start, end).every((head) => head === card)) continue;
      const row = Math.max(...nextRow.slice(card.start, end));
      if (row < firstRow || (row === firstRow && card.rank < selected.rank)) {
        selected = card;
        firstRow = row;
      }
    }
    const placement = gridCardPlacement(
      cards[selected.index],
      track,
      gutter,
      columns,
      firstRow,
      selected.start,
    );
    reserve(selected, placement);
  }
  return compacted;
}
export function stackGridCards(cards, slots, track, gutter) {
  const ordered = gridReadingOrder(slots);
  const placements = [];
  let row = 1;
  for (let i = 0; i < ordered.length; i++) {
    const { index, placement: slot } = ordered[i];
    const current = gridCardPlacement(cards[index], track, gutter, 2, row, slot.start);
    placements[index] = current;
    const next = ordered[i + 1];
    if (
      current.width === 1 &&
      current.start === 0 &&
      next?.placement.width === 1 &&
      next.placement.start === 1 &&
      next.placement.row === slot.row
    ) {
      const partner = gridCardPlacement(cards[next.index], track, gutter, 2, row, 1);
      placements[next.index] = partner;
      row += Math.max(current.span, partner.span);
      i++;
    } else {
      row += current.span;
    }
  }
  return placements;
}
export function sameGridSlot(a, b) {
  return a.row === b.row && a.start === b.start;
}
export function gridReadingOrder(placements) {
  return placements
    .map((placement, index) => ({
      placement,
      index,
    }))
    .sort(
      (a, b) =>
        a.placement.row - b.placement.row ||
        a.placement.start - b.placement.start ||
        (b.placement.width ?? 0) - (a.placement.width ?? 0) ||
        (a.placement.anchorStart ?? a.placement.start) -
          (b.placement.anchorStart ?? b.placement.start),
    );
}
export function gridOpenSlot(layout, index, start, pointerRow) {
  const { cards, placements, track, gutter, columns } = layout;
  const candidate = gridCardPlacement(cards[index], track, gutter, columns, 1, start);
  for (const other of placements) {
    if (!gridCardsShareTracks(candidate, other)) continue;
    const end = other.row + other.span;
    if (other.row <= pointerRow && pointerRow < end) return;
    if (end <= pointerRow) candidate.row = Math.max(candidate.row, end);
  }
  return gridCardFits(candidate, columns, []) ? candidate : undefined;
}
export function gridCardSwap(layout, source, target) {
  if (source === target || source < 0 || target < 0) return;
  const { cards, placements, track, gutter, columns } = layout;
  const from = placements[source];
  const to = placements[target];
  const moved = gridCardPlacement(cards[source], track, gutter, columns, to.row, to.start);
  const replaced = gridCardPlacement(cards[target], track, gutter, columns, from.row, from.start);
  // Equal spans can exchange anchors. Reflow makes room for their new heights.
  if (from.width === to.width) return [moved, replaced];
  const occupied = placements.filter((_, index) => index !== source && index !== target);
  if (
    gridCardFits(moved, columns, occupied) &&
    gridCardFits(replaced, columns, [...occupied, moved])
  ) {
    return [moved, replaced];
  }
}
export function reflowGridDrop(layout, source, target, edge) {
  const { cards, placements, track, gutter, columns } = layout;
  const anchor = placements[target];
  const width = gridCardWidth(cards[source], columns);
  const start = Math.floor(anchor.start / width) * width;
  const row = edge === 'after' ? anchor.row + anchor.span : anchor.row;
  const inserted = gridCardPlacement(cards[source], track, gutter, columns, row, start);
  return placeAndPushGridCards(placements, columns, source, inserted);
}
export function placeAndPushGridCards(placements, columns, source, inserted) {
  const next = [...placements];
  next[source] = inserted;

  // Keep each card in its lane and push down only when an earlier card blocks it.
  const nextRow = Array(columns).fill(1);
  for (const { placement, index } of gridReadingOrder(placements)) {
    if (index === source) continue;
    const end = placement.start + placement.width;
    const candidate = {
      ...placement,
      row: Math.max(placement.row, ...nextRow.slice(placement.start, end)),
    };
    if (gridCardsOverlap(candidate, inserted)) candidate.row = inserted.row + inserted.span;
    next[index] = candidate;
    nextRow.fill(candidate.row + candidate.span, candidate.start, end);
  }
  return next;
}
export function planCardGridDrop(layout, source, target, edge, slot) {
  const { cards, placements, columns, track, gutter } = layout;
  let next;
  if (slot) {
    next = placeAndPushGridCards(placements, columns, source, slot);
  } else if (edge === 'swap') {
    const swapped = gridCardSwap(layout, source, target);
    if (!swapped) return;
    next = [...placements];
    [next[source], next[target]] = swapped;
  } else if (target >= 0 && target !== source && (edge === 'before' || edge === 'after')) {
    next = reflowGridDrop(layout, source, target, edge);
  } else {
    return;
  }
  const result = compactGridCards(cards, next, track, gutter, columns);
  return result.some((placement, index) => !sameGridSlot(placement, placements[index]))
    ? result
    : undefined;
}
export function cardGridDragRect(layout, tracks, index, placement) {
  const left = tracks[placement.start];
  const top = (placement.row - 1) * layout.track;
  const right = tracks[placement.start + placement.width] - layout.gutter;
  const height = gridCardHeight(layout.cards[index], placement.start);
  return {
    left,
    top,
    right,
    bottom: top + height,
  };
}
export function cardGridDragGeometry(layout, widths, height) {
  const tracks = [0];
  for (const width of widths) tracks.push(tracks.at(-1) + width + layout.gutter);
  const rects = layout.placements.map((placement, index) =>
    cardGridDragRect(layout, tracks, index, placement),
  );
  return {
    tracks,
    rects,
    width: tracks.at(-1) - layout.gutter,
    height,
  };
}
export function findCardGridDrop(layout, geometry, source, x, y) {
  if (x < 0 || x >= geometry.width || y < 0 || y >= geometry.height) return;
  function resolve(target, edge, slot) {
    const placements = planCardGridDrop(layout, source, target, edge, slot);
    if (placements)
      return {
        target,
        edge,
        slot,
        placements,
      };
  }

  // Use the board as it was at pickup, so a card sliding under a stationary pointer cannot change the drop.
  let gapTarget;
  let nearest = layout.gutter + layout.track;
  for (const [index, rect] of geometry.rects.entries()) {
    if (x < rect.left || x >= rect.right) continue;
    if (y >= rect.top && y < rect.bottom) {
      if (index === source) return;
      const fraction = (y - rect.top) / (rect.bottom - rect.top);
      const swap = fraction >= 0.25 && fraction <= 0.75 ? resolve(index, 'swap') : undefined;
      return swap ?? resolve(index, fraction < 0.5 ? 'before' : 'after');
    }
    if (index === source) continue;
    const above = y < rect.top;
    const distance = above ? rect.top - y : y - rect.bottom;
    if (distance < nearest) {
      nearest = distance;
      gapTarget = {
        index,
        edge: above ? 'before' : 'after',
      };
    }
  }
  if (gapTarget) return resolve(gapTarget.index, gapTarget.edge);
  const { cards, columns, track } = layout;
  const width = gridCardWidth(cards[source], columns);
  for (let start = 0; start + width <= columns; start += width) {
    if (x < geometry.tracks[start] || x >= geometry.tracks[start + width] - layout.gutter) continue;
    const slot = gridOpenSlot(layout, source, start, Math.floor(y / track) + 1);
    if (slot) return resolve(-1, 'append', slot);
  }
}
export function beginCardGridDrag(item, group, originX, originY) {
  const layout = cardGridLayouts.get(group);
  const source = layout?.cards.findIndex((card) => card.id === item.dataset.reorderItem);
  if (!layout || source < 0) return;
  const { elements, placements: original } = layout;
  const sourceRect = item.getBoundingClientRect();
  const grabX = originX - sourceRect.left;
  const grabY = originY - sourceRect.top;
  const widths = getComputedStyle(group).gridTemplateColumns.split(/\s+/).map(parseFloat);
  const geometry = cardGridDragGeometry(layout, widths, group.getBoundingClientRect().height);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ghost = item.cloneNode(true);
  ghost.classList.remove('reorder-dragging');
  ghost.classList.add('card-grid-lifted');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  for (const element of [
    ghost,
    ...ghost.querySelectorAll('[id], [data-reorder-item], [data-reorder-group]'),
  ]) {
    element.removeAttribute('id');
    element.removeAttribute('data-reorder-item');
    element.removeAttribute('data-reorder-group');
  }
  ghost.style.width = `${sourceRect.width}px`;
  document.body.append(ghost);
  const opening = document.createElement('div');
  opening.className = 'card-grid-opening';
  opening.setAttribute('aria-hidden', 'true');
  group.append(opening);
  item.setAttribute('data-grid-drag-source', '');
  activeCardGridDrags.add(group);
  let animations = [];
  let current;
  let lastX = Infinity;
  let lastY = Infinity;
  function placeOpening(placement) {
    const rect = cardGridDragRect(layout, geometry.tracks, source, placement);
    Object.assign(opening.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.right - rect.left}px`,
      height: `${rect.bottom - rect.top}px`,
    });
  }
  function showPlacements(placements, animate) {
    const oldRects = animate ? elements.map((element) => element.getBoundingClientRect()) : [];
    animations.forEach((animation) => animation.cancel());
    animations = [];
    applyCardGridPlacements(elements, placements);
    if (!animate) return;
    const newRects = elements.map((element) => element.getBoundingClientRect());
    elements.forEach((element, index) => {
      if (index === source || !element.animate) return;
      const x = oldRects[index].left - newRects[index].left;
      const y = oldRects[index].top - newRects[index].top;
      if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
      animations.push(
        element.animate(
          [
            {
              transform: `translate(${x}px, ${y}px)`,
            },
            {
              transform: 'none',
            },
          ],
          {
            duration: 180,
            easing: 'cubic-bezier(.2,.7,.2,1)',
          },
        ),
      );
    });
  }
  placeOpening(original[source]);
  return {
    update(x, y) {
      ghost.style.translate = `${x - grabX}px ${y - grabY}px`;
      const bounds = group.getBoundingClientRect();
      const localX = x - bounds.left;
      const localY = y - bounds.top;
      const inside =
        localX >= 0 && localX < geometry.width && localY >= 0 && localY < geometry.height;
      // Keep the chosen opening through small pointer movements at a zone boundary.
      if (inside && Math.hypot(localX - lastX, localY - lastY) < 6) return current;
      lastX = localX;
      lastY = localY;
      const next = inside ? findCardGridDrop(layout, geometry, source, localX, localY) : undefined;
      if (
        next?.target === current?.target &&
        next?.edge === current?.edge &&
        next?.slot?.row === current?.slot?.row &&
        next?.slot?.start === current?.slot?.start
      )
        return current;
      current = next;
      const placements = next?.placements ?? original;
      showPlacements(placements, !reduceMotion);
      placeOpening(placements[source]);
      return current;
    },
    clear(committing) {
      ghost.remove();
      opening.remove();
      item.removeAttribute('data-grid-drag-source');
      activeCardGridDrags.delete(group);
      showPlacements(original, !committing && !reduceMotion && group.isConnected);
    },
  };
}
export function cardGridOwner(portalId) {
  return portalId === NYC_ROUTE ? state.nycLayout : portalById(portalId);
}
export function gridSlotSnapshot(
  cards,
  placements,
  previous = [],
  moved = [],
  intent = previous,
  mode,
) {
  const active = new Map(
    cards.map((card, index) => [
      card.id,
      {
        card,
        placement: placements[index],
      },
    ]),
  );
  // A hidden card or a displaced routine keeps its preferred slot behind the visible occupants.
  const deferred = previous.filter(({ id, row, start }) => {
    const current = active.get(id);
    return (
      !current ||
      (current.card.scheduled &&
        !moved.includes(id) &&
        (row !== current.placement.row || start !== current.placement.start))
    );
  });
  const deferredIds = new Set(deferred.map(({ id }) => id));
  const preferred = new Map(intent.map((slot) => [slot.id, slot]));
  const visible = cards.flatMap(({ id, preferredHalf, half }, index) => {
    if (deferredIds.has(id)) return [];
    const { row, start } = placements[index];
    const halfOffset = preferredHalf && !half ? (preferred.get(id)?.start ?? 0) % 2 : 0;
    return [
      {
        id,
        row,
        start: start + halfOffset,
      },
    ];
  });
  if (mode === 'single') {
    const byId = new Map(visible.map((slot) => [slot.id, slot]));
    const order = gridReadingOrder(placements).map(({ index }) => cards[index]);
    for (let index = 1; index < order.length; index++) {
      const left = order[index - 1];
      const right = order[index];
      if (!left.preferredHalf || !right.preferredHalf) continue;
      const before = byId.get(left.id);
      const after = byId.get(right.id);
      if (
        before?.start === 0 &&
        after?.start === 1 &&
        preferred.get(left.id)?.row === preferred.get(right.id)?.row
      ) {
        after.row = before.row;
      }
    }
  }
  return [...visible, ...deferred];
}
export function moveCardGridItem(sourceId, group, next) {
  const layout = cardGridLayouts.get(group);
  if (!layout || !next) return;
  const { cards, placements, columns } = layout;
  const source = cards.findIndex((card) => card.id === sourceId);
  if (source < 0) return;
  const moved = next.flatMap((placement, index) =>
    sameGridSlot(placement, placements[index]) ? [] : [cards[index].id],
  );
  const portalId = group.dataset.reorderPortal;
  const owner = portalId === NYC_ROUTE ? (state.nycLayout ??= {}) : cardGridOwner(portalId);
  if (!owner) return;
  owner.slots ??= {};
  owner.slots[columns] = gridSlotSnapshot(
    cards,
    next,
    layout.slots ?? owner.slots[columns],
    moved,
    layout.intent,
    layout.mode,
  );
  save();
  render();
  document.querySelector('#list-order-status').textContent =
    `${cards[source].label ?? 'Card'} moved`;
}
export function moveCardGridByOffset(item, group, offset) {
  const layout = cardGridLayouts.get(group);
  if (!layout) return;
  const order = gridReadingOrder(layout.placements);
  const active = order.findIndex(
    ({ index }) => layout.cards[index].id === item.dataset.reorderItem,
  );
  const next = order[active + offset];
  if (active < 0 || !next) return;
  const placements = planCardGridDrop(
    layout,
    order[active].index,
    next.index,
    offset < 0 ? 'before' : 'after',
  );
  if (placements) moveCardGridItem(item.dataset.reorderItem, group, placements);
}
export function removeCardGridSlot(owner, id) {
  for (const columns of Object.keys(owner?.slots ?? {})) {
    owner.slots[columns] = owner.slots[columns].filter((position) => position.id !== id);
  }
}
export let portalLayoutObserver;
let portalLayoutFrame;
export function halfCardFits(columnWidth, gap, minimum) {
  return (columnWidth - gap) / 2 >= minimum;
}
export function gridMainColumnWidth(boardWidth, gap, ratio) {
  return ((boardWidth - 3 * gap) * Math.min(1, ratio)) / (1 + ratio) + gap;
}
export function cardGridMode(boardWidth, gap, ratio, minColumn, minPair) {
  if (boardWidth < minPair) return 'single';
  return gridMainColumnWidth(boardWidth, gap, ratio) >= minColumn ? 'wide' : 'compact';
}
export function responsiveGridIntent(cards, saved, columns, dashboard) {
  const preferred = cards.map((card) => ({
    ...card,
    half: card.preferredHalf ?? card.half,
  }));
  const wide = gridIntent(preferred, 4, saved?.[4], dashboard);
  if (columns === 4)
    return {
      wide,
      active: wide,
    };
  if (saved?.[2]?.length)
    return {
      wide,
      active: gridIntent(preferred, 2, saved[2]),
    };
  const byId = new Map(preferred.map((card) => [card.id, card]));
  const order = gridReadingOrder(wide).map(({ placement }) => byId.get(placement.id));
  return {
    wide,
    active: defaultGridSlots(order, 2),
  };
}
export function rememberUnplacedCards(saved, intent) {
  if (!saved?.length) return intent;
  const remembered = new Set(saved.map((slot) => slot.id));
  const added = intent.filter((slot) => !remembered.has(slot.id));
  if (!added.length) return saved;
  let end = saved.reduce((last, slot) => Math.max(last, slot.row), 0);
  const start = added[0].row;
  const span = added.reduce((last, slot) => Math.max(last, slot.row - start + 1), 0);
  if (!Number.isSafeInteger(end + span)) {
    // Old exports can contain large coordinates. Keep their relative order if there is no room to append.
    const uniqueRows = [...new Set(saved.map((slot) => slot.row))].sort((a, b) => a - b);
    const rank = new Map(uniqueRows.map((row, index) => [row, index + 1]));
    saved = saved.map((slot) => ({
      ...slot,
      row: rank.get(slot.row),
    }));
    end = uniqueRows.length;
  }
  return [
    ...saved,
    ...added.map((slot) => ({
      ...slot,
      row: end + (slot.row - start) + 1,
    })),
  ];
}
export function retainCardGridIntent(panel) {
  const grid = panel?.closest(gridSelector);
  const layout = cardGridLayouts.get(grid);
  if (!layout) return;
  const owner = cardGridOwner(grid.dataset.reorderPortal);
  if (!owner) return;
  owner.slots ??= {};
  owner.slots[4] = rememberUnplacedCards(owner.slots[4], layout.wideSlots);
  if (layout.columns === 2 && owner.slots[2]?.length) {
    owner.slots[2] = rememberUnplacedCards(owner.slots[2], layout.intent);
  }
}
export function applyCardGridPlacements(elements, placements) {
  placements.forEach(({ row, span, column }, index) => {
    const style = elements[index].style;
    for (const [key, value] of Object.entries({
      '--portal-card-row': String(row),
      '--portal-card-span': String(span),
      '--portal-card-column': column,
    })) {
      if (style.getPropertyValue(key) !== value) style.setProperty(key, value);
    }
  });
}
export function refreshPortalLayout() {
  portalLayoutObserver?.disconnect();
  if (portalLayoutFrame !== undefined) cancelAnimationFrame(portalLayoutFrame);
  portalLayoutFrame = undefined;
  if (typeof ResizeObserver === 'undefined') return;
  const grids = [...document.querySelectorAll(gridSelector)].map((grid) => ({
    grid,
    elements: [...grid.children]
      .filter((child) => child.matches('.panel[data-reorder-item]'))
      .sort(
        (a, b) => Number(a.dataset.gridLayoutOrder ?? 0) - Number(b.dataset.gridLayoutOrder ?? 0),
      ),
  }));
  if (!grids.length) {
    syncLiveCardWidthNote?.();
    return;
  }
  function measureGrid({ grid, elements }) {
    if (!grid.isConnected || !grid.clientWidth || activeCardGridDrags.has(grid)) return;
    const styles = getComputedStyle(grid);
    const roomGap = parseFloat(styles.getPropertyValue('--grid-room-gap'));
    const ratio = parseFloat(styles.getPropertyValue('--portal-left-track')) || 1;
    const mode = cardGridMode(
      grid.clientWidth,
      roomGap,
      ratio,
      parseFloat(styles.getPropertyValue('--grid-column-min')),
      parseFloat(styles.getPropertyValue('--grid-pair-min')),
    );
    if (grid.dataset.gridMode !== mode) grid.dataset.gridMode = mode;
    const gap = parseFloat(styles.columnGap) || 0;
    const columns = mode === 'wide' ? 4 : 2;
    const columnWidth =
      columns === 4 ? gridMainColumnWidth(grid.clientWidth, gap, ratio) : grid.clientWidth;
    const track = parseFloat(styles.getPropertyValue('--portal-track'));
    const allCards = elements.map((element) => {
      const preferredHalf = element.dataset.cardWidth === 'half';
      const half =
        preferredHalf &&
        mode !== 'single' &&
        halfCardFits(
          columnWidth,
          gap,
          parseFloat(getComputedStyle(element).getPropertyValue('--card-half-min')),
        );
      element.toggleAttribute('data-card-half', half);
      const heading = element.querySelector('h2');
      const label =
        heading?.getAttribute('aria-label') ||
        (heading?.getAttribute('role') !== 'presentation'
          ? heading?.textContent.trim()
          : undefined);
      return {
        id: element.dataset.reorderItem,
        label,
        wide: element.hasAttribute('data-card-wide'),
        half,
        preferredHalf,
        defaultColumn: element.dataset.cardDefaultColumn,
        scheduled: element.hasAttribute('data-dashboard-routine'),
      };
    });
    const visible = elements.filter((element) => !element.hidden);
    const cards = allCards.filter((_, index) => !elements[index].hidden);
    measureGridCardHeights(visible, cards, columns);
    const portalId = grid.dataset.reorderPortal;
    const saved = cardGridOwner(portalId)?.slots;
    const { wide, active: intent } = responsiveGridIntent(
      allCards,
      saved,
      columns,
      portalId === DASHBOARD_PORTAL_ID,
    );
    const slots = saved?.[columns] ?? [];
    const remembered = new Set(slots.map((slot) => slot.id));
    const hidden = new Set(
      allCards.filter((_, index) => elements[index].hidden).map((card) => card.id),
    );
    const deferred = intent.filter((slot) => hidden.has(slot.id) && !remembered.has(slot.id));
    const placements = placeGridCards(cards, track, gap, columns, intent);
    cardGridLayouts.set(grid, {
      cards,
      elements: visible,
      placements,
      track,
      gutter: gap,
      columns,
      mode,
      slots: [...slots, ...deferred],
      intent,
      wideSlots: wide,
    });
    applyCardGridPlacements(visible, placements);
    // CSS follows visual order where supported. Other browsers reconcile the React card order.
    if (grid.hasAttribute('data-react-card-board') && !CSS.supports('reading-flow', 'grid-rows')) {
      const order = gridReadingOrder(placements).map(({ index }) => cards[index].id);
      const previous = boardReadingOrders.get(grid);
      if (order.length !== previous?.length || order.some((id, index) => id !== previous[index])) {
        boardReadingOrders.set(grid, order);
        grid.dispatchEvent(new CustomEvent('hq-board-reading-order', { detail: order }));
      }
    }
  }
  const measure = () => {
    portalLayoutFrame = undefined;
    grids.forEach(measureGrid);
    syncLiveCardWidthNote?.();
  };
  // Measuring both column widths temporarily changes card sizes. Run observer-driven
  // measurements in the next frame, outside ResizeObserver's delivery loop, and coalesce
  // notifications. Initial layout remains synchronous; replacement cancels stale work.
  portalLayoutObserver = new ResizeObserver(() => {
    portalLayoutFrame ??= requestAnimationFrame(measure);
  });
  measure();
  for (const layout of grids) {
    portalLayoutObserver.observe(layout.grid);
    for (const card of layout.elements) portalLayoutObserver.observe(card);
  }
}
let initialized = false;
export function initializeCardLayoutModule() {
  if (initialized) return;
  initialized = true;
  cardGridLayouts = new WeakMap();
  activeCardGridDrags = new WeakSet();
}
