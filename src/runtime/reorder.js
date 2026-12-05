import { pageScrollContainer } from './page-scroll.js';

export function reorderEntries(entries, sourceId, targetId, includes = () => true) {
  const positions = entries.flatMap((entry, index) => (includes(entry) ? [index] : []));
  const ordered = positions.map((index) => entries[index]);
  const from = ordered.findIndex((entry) => entry.id === sourceId);
  const to = ordered.findIndex((entry) => entry.id === targetId);
  if (from < 0 || to < 0 || from === to) return entries;
  ordered.splice(to, 0, ordered.splice(from, 1)[0]);
  const result = [...entries];
  positions.forEach((index, position) => {
    result[index] = ordered[position];
  });
  return result;
}
export function bindReordering(
  root,
  onMove,
  beginGridDrag,
  { findDrop, scrollContainer, keyboardGridMove } = {},
) {
  const holdDelay = 320;
  const movementThreshold = 8;
  let drag;
  let suppressClickUntil = 0;
  function begin(target, id, x, y, touch = false) {
    if (drag) return;
    suppressClickUntil = 0;
    if (
      target.closest(
        'button:not([data-reorder-button]), input, select, textarea, [data-no-reorder]',
      )
    )
      return;
    const item = target.closest('[data-reorder-item]');
    const group = item?.closest('[data-reorder-group]');
    if (!group) return;
    if (
      item.hasAttribute('data-reorder-handle-only') &&
      target.closest('[data-reorder-handle]')?.closest('[data-reorder-item]') !== item
    )
      return;
    const siblings = [...group.querySelectorAll('[data-reorder-item]')].filter(
      (row) => row.closest('[data-reorder-group]') === group,
    );
    const taskCards = group.hasAttribute('data-reorder-task-transfer')
      ? [...root.querySelectorAll('[data-task-drop-card]')].filter(
          (card) =>
            card.dataset.taskDropArea === group.dataset.reorderArea &&
            card.dataset.taskDropCard !== group.dataset.reorderCard,
        )
      : [];
    const openSlots = beginGridDrag && group.hasAttribute('data-reorder-open-slots');
    if (siblings.length < 2 && !openSlots && !taskCards.length && !findDrop) return;
    const mouseGrip = !touch && target.closest('[data-reorder-mouse-immediate]');
    drag = {
      id,
      item,
      group,
      x,
      y,
      touch,
      taskCards,
      openSlots,
      mouseGrip,
    };
    const activate = (showPickup = true) => {
      if (!item.isConnected) {
        clearDrag();
        return;
      }
      drag.active = true;
      if (showPickup) item.classList.add('reorder-dragging');
      if (!touch && !mouseGrip) {
        try {
          root.setPointerCapture(id);
        } catch {
          clearDrag();
        }
      }
    };
    if (target.closest('[data-reorder-immediate]') || mouseGrip) activate(!mouseGrip);
    else if (openSlots && !touch && target.closest('[data-card-grid-grip]')) activate(false);
    else drag.timer = setTimeout(activate, holdDelay);
  }
  function clearDrag({ committing = false } = {}) {
    if (!drag) return;
    clearTimeout(drag.timer);
    if (drag.frame !== undefined) cancelAnimationFrame(drag.frame);
    drag.item.classList.remove('reorder-dragging');
    drag.target?.removeAttribute('data-reorder-drop');
    drag.grid?.clear(committing);
    drag = undefined;
  }
  function updateTarget() {
    if (drag.openSlots) {
      drag.drop = drag.grid?.update(drag.x, drag.y);
      return;
    }
    const hit = document.elementFromPoint(drag.x, drag.y);
    if (findDrop) {
      const drop = findDrop(hit, drag.item, drag.y);
      markTarget(drop?.target, drop?.edge);
      return;
    }
    let hovered = hit?.closest('[data-reorder-item]');
    const taskCard = drag.taskCards.find((card) => card.contains(hit));
    const hoveredGroup = hovered?.closest('[data-reorder-group]');
    const taskRow =
      taskCard &&
      hovered !== taskCard &&
      hoveredGroup?.hasAttribute('data-reorder-task-transfer') &&
      hoveredGroup.dataset.taskDoneGroup === drag.group.dataset.taskDoneGroup
        ? hovered
        : undefined;
    while (!taskCard && hovered && hovered.closest('[data-reorder-group]') !== drag.group) {
      hovered = hovered.parentElement?.closest('[data-reorder-item]');
    }
    const target = taskCard
      ? (taskRow ?? taskCard)
      : hovered && hovered !== drag.item
        ? hovered
        : null;
    let edge;
    if (target && target === taskCard) edge = 'append';
    else if (target && taskCard) {
      const bounds = target.getBoundingClientRect();
      edge = drag.y < bounds.top + bounds.height / 2 ? 'before' : 'after';
    } else if (target) {
      const after = Boolean(
        drag.item.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      const inline =
        drag.group.dataset.reorderLayout === 'grid' && drag.item.offsetTop === target.offsetTop;
      edge = (after ? 'after' : 'before') + (inline ? '-inline' : '');
    }
    markTarget(target, edge, taskCard?.dataset.taskDropCard);
  }
  function markTarget(target, edge, taskCard) {
    if (target === drag.target && edge === drag.edge && taskCard === drag.taskCard) return;
    drag.target?.removeAttribute('data-reorder-drop');
    drag.target = target;
    drag.edge = edge;
    drag.taskCard = taskCard;
    if (target) target.setAttribute('data-reorder-drop', edge);
  }
  function autoScroll() {
    if (!drag?.moving) return;
    if (!drag.item.isConnected) {
      clearDrag();
      return;
    }
    const pageScroller = pageScrollContainer();
    const pageBounds = pageScroller?.getBoundingClientRect();
    const top = (pageBounds?.top ?? 0) + 64;
    const bottom = (pageBounds?.bottom ?? window.innerHeight) - 64;
    const speed =
      drag.y < top
        ? -Math.ceil((top - drag.y) / 4)
        : drag.y > bottom
          ? Math.ceil((drag.y - bottom) / 4)
          : 0;
    if (speed && (!pageScroller || pageScroller.contains(drag.item))) {
      (pageScroller ?? window).scrollBy(0, speed);
      updateTarget();
    }
    if (drag.group.dataset.reorderScroll === 'horizontal') {
      const bounds = drag.group.getBoundingClientRect();
      if (drag.y >= bounds.top && drag.y <= bounds.bottom) {
        const start = bounds.left + 24;
        const end = bounds.right - 24;
        const distance = drag.x < start ? drag.x - start : drag.x > end ? drag.x - end : 0;
        const previous = drag.group.scrollLeft;
        drag.group.scrollLeft += Math.max(-12, Math.min(12, distance / 3));
        if (drag.group.scrollLeft !== previous) updateTarget();
      }
    }
    const verticalScroller =
      scrollContainer?.() ?? (drag.group.dataset.reorderScroll === 'vertical' ? drag.group : null);
    if (verticalScroller) {
      const bounds = verticalScroller.getBoundingClientRect();
      if (drag.x >= bounds.left && drag.x <= bounds.right) {
        const start = bounds.top + 24;
        const end = bounds.bottom - 24;
        const distance = drag.y < start ? drag.y - start : drag.y > end ? drag.y - end : 0;
        const previous = verticalScroller.scrollTop;
        verticalScroller.scrollTop += Math.max(-12, Math.min(12, distance / 3));
        if (verticalScroller.scrollTop !== previous) updateTarget();
      }
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }
  function move(x, y) {
    if (!drag.item.isConnected) {
      clearDrag();
      return;
    }
    if (!drag.active) {
      if (Math.hypot(x - drag.x, y - drag.y) >= movementThreshold) {
        if (!drag.touch) suppressClickUntil = Date.now() + 500;
        clearDrag();
      }
      return;
    }
    if (!drag.moving) {
      if (Math.hypot(x - drag.x, y - drag.y) < movementThreshold) return;
      if (drag.mouseGrip) {
        try {
          root.setPointerCapture(drag.id);
        } catch {
          clearDrag();
          return;
        }
      }
      drag.item.classList.add('reorder-dragging');
      if (drag.openSlots) drag.grid = beginGridDrag(drag.item, drag.group, drag.x, drag.y);
      drag.moving = true;
      drag.frame = requestAnimationFrame(autoScroll);
    }
    drag.x = x;
    drag.y = y;
    updateTarget();
  }
  function release(x, y) {
    if (!drag.active) {
      clearDrag();
      return;
    }
    // A held press can still produce a native click on release.
    if (drag.moving || !drag.mouseGrip) suppressClickUntil = Date.now() + 500;
    if (drag.moving && drag.item.isConnected) {
      drag.x = x;
      drag.y = y;
      updateTarget();
    } else {
      markTarget(undefined);
    }
    const { item, target, group, edge, taskCard, drop } = drag;
    clearDrag({
      committing: Boolean(drop),
    });
    if (drop) onMove(item.dataset.reorderItem, undefined, group, drop);
    else if (target)
      onMove(
        item.dataset.reorderItem,
        edge === 'append' && taskCard !== undefined ? undefined : target.dataset.reorderItem,
        group,
        {
          edge,
          taskCard,
        },
      );
  }
  if (keyboardGridMove) {
    const reorderControl = '[data-card-grid-grip], [data-reorder-button], a[data-reorder-item]';
    root.addEventListener('keydown', (event) => {
      if (
        !event.altKey ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.isComposing
      )
        return;
      const offset =
        event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? -1
          : event.key === 'ArrowDown' || event.key === 'ArrowRight'
            ? 1
            : 0;
      const control = event.target.closest(reorderControl);
      const item = control?.closest('[data-reorder-item]');
      const group = item?.closest('[data-reorder-group]');
      if (!offset || !item || !group) return;
      if (group.hasAttribute('data-reorder-open-slots')) {
        if (!control.hasAttribute('data-card-grid-grip')) return;
        event.preventDefault();
        keyboardGridMove(item, group, offset);
      } else {
        const items = [...group.querySelectorAll('[data-reorder-item]')].filter(
          (candidate) => candidate.closest('[data-reorder-group]') === group && !candidate.hidden,
        );
        event.preventDefault();
        const target = items[items.indexOf(item) + offset];
        if (!target) return;
        onMove(item.dataset.reorderItem, target.dataset.reorderItem, group, {
          edge: offset < 0 ? 'before' : 'after',
        });
      }
      if (control.isConnected) control.focus({ preventScroll: true });
    });
  }

  root.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' && event.isPrimary && event.button === 0) {
      begin(event.target, event.pointerId, event.clientX, event.clientY);
    }
  });
  window.addEventListener('pointermove', (event) => {
    if (drag && !drag.touch && drag.id === event.pointerId) move(event.clientX, event.clientY);
  });
  window.addEventListener('pointerup', (event) => {
    if (drag && !drag.touch && drag.id === event.pointerId) release(event.clientX, event.clientY);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, (event) => {
      if (drag && !drag.touch && drag.id === event.pointerId) clearDrag();
    });
  }
  window.addEventListener('blur', clearDrag);
  window.addEventListener('resize', () => {
    if (drag?.grid) clearDrag();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !drag) return;
    event.preventDefault();
    suppressClickUntil = Infinity;
    clearDrag();
  });
  root.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length !== 1) {
        if (drag?.touch) clearDrag();
        return;
      }
      const touch = event.changedTouches[0];
      begin(event.target, touch.identifier, touch.clientX, touch.clientY, true);
    },
    {
      passive: true,
    },
  );
  root.addEventListener(
    'touchmove',
    (event) => {
      if (!drag?.touch) return;
      const touch = [...event.changedTouches].find((touch) => touch.identifier === drag.id);
      if (!touch) return;
      if (drag.active && event.cancelable) event.preventDefault();
      move(touch.clientX, touch.clientY);
    },
    {
      passive: false,
    },
  );
  root.addEventListener(
    'touchend',
    (event) => {
      if (!drag?.touch) return;
      const touch = [...event.changedTouches].find((touch) => touch.identifier === drag.id);
      if (!touch) return;
      if (drag.active && event.cancelable) event.preventDefault();
      release(touch.clientX, touch.clientY);
    },
    {
      passive: false,
    },
  );
  root.addEventListener('touchcancel', () => {
    if (drag?.touch) clearDrag();
  });
  root.addEventListener(
    'click',
    (event) => {
      if (event.detail === 0 || Date.now() > suppressClickUntil) return;
      event.preventDefault();
      event.stopPropagation();
      suppressClickUntil = 0;
    },
    {
      capture: true,
    },
  );
  root.addEventListener('contextmenu', (event) => {
    if (drag?.active && drag.item.contains(event.target)) event.preventDefault();
  });
}
