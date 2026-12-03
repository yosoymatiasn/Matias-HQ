interface InlineEditQueueOptions {
  save(): void;
  changed(): void;
  schedule?(callback: () => void, delay: number): () => void;
}
/** One pending callback per source: applies now, saves after idle, and can reapply after a cross-tab update. */
export function createInlineEditQueue({
  save,
  changed,
  schedule = (callback, delay) => {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  },
}: InlineEditQueueOptions) {
  const pending = new Map<string, () => boolean>();
  let cancel: (() => void) | undefined;
  const flush = () => {
    if (pending.size) save();
  };
  return Object.freeze({
    get size() {
      return pending.size;
    },
    add(key: string, apply: () => boolean) {
      if (!apply()) return;
      pending.set(key, apply);
      cancel?.();
      cancel = schedule(flush, 300);
      changed();
    },
    flush,
    clear() {
      cancel?.();
      cancel = undefined;
      pending.clear();
    },
    reapply() {
      for (const [key, apply] of pending) if (!apply()) pending.delete(key);
    },
  });
}
