// Temporary boundary between the classic runtime and typed React features.
// This file shares the legacy script scope; React never reads global state directly.
(() => {
  const listeners = new Set();
  const noteSnapshots = new Map();
  let renderer;

  function notify() {
    for (const listener of [...listeners]) listener();
  }

  window.hqBridge = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getNote(ownerId, cardId) {
      const owner = portalById(ownerId);
      const card = owner?.cards.find((candidate) => candidate.id === cardId);
      if (!card || card.type !== 'notes') return null;
      const key = JSON.stringify([ownerId, cardId]);
      const text = (card.id === 'notes' ? owner.notes : card.note) ?? '';
      const label = portalCardLabel(card);
      const rows = card.appearance === 'compact' ? 1 : 3;
      const previous = noteSnapshots.get(key);
      if (previous?.text === text && previous.label === label && previous.rows === rows)
        return previous;
      const next = Object.freeze({ text, label, rows });
      noteSnapshots.set(key, next);
      return next;
    },
    updateNote(ownerId, cardId, text) {
      queueInlineEdit(JSON.stringify(['note', ownerId, cardId]), () => {
        const owner = portalById(ownerId);
        const card = owner?.cards.find((candidate) => candidate.id === cardId);
        if (!card || card.type !== 'notes') return false;
        if (card.id === 'notes') owner.notes = text;
        else card.note = text;
        return true;
      });
    },
    notify,
    beforeRender() {
      renderer?.unmount();
      noteSnapshots.clear();
    },
    afterRender() {
      renderer?.mount();
      notify();
    },
    attachRenderer(next) {
      renderer?.unmount();
      renderer = next;
      next.mount();
      return () => {
        if (renderer !== next) return;
        next.unmount();
        renderer = undefined;
        noteSnapshots.clear();
      };
    },
  };
})();
