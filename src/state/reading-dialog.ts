import type { CardSource, ReadingCopy } from '../domain/cards';
export interface ReadingDraft {
  title: string;
  url: string;
  text: string;
  source: string;
  kind: string;
  minutes: string;
  read: boolean;
}
export interface ReadingDialogCopy extends ReadingCopy {
  readonly edit: string;
  readonly pool: string;
  readonly unread: string;
  readonly title: string;
  readonly url: string;
  readonly text: string;
  readonly details: string;
  readonly source: string;
  readonly kind: string;
  readonly minutes: string;
  readonly remove: string;
  readonly save: string;
  readonly open: string;
  readonly close: string;
}
export interface ReadingListItem {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
  readonly url: string;
  readonly external: boolean;
  readonly hasText: boolean;
  readonly read: boolean;
}
export interface ReadingDialogRequest {
  readonly source: CardSource;
  readonly kind: 'pool' | 'document' | 'edit';
  readonly itemId?: string;
  readonly fromPool?: boolean;
  readonly focusId?: string;
}
export type ReadingDialogOpening = Readonly<{
  source: CardSource;
  lang: string;
  copy: ReadingDialogCopy;
}> &
  (
    | Readonly<{ kind: 'pool'; title: string; items: readonly ReadingListItem[] }>
    | Readonly<{
        kind: 'document';
        item: ReadingListItem & { readonly text: string };
        fromPool: boolean;
      }>
    | Readonly<{
        kind: 'edit';
        itemId?: string;
        initial: Readonly<ReadingDraft>;
        textLimit: number;
      }>
  );
export interface ReadingDialogSession {
  readonly opening: ReadingDialogOpening;
  toggle(id: string, read: boolean): boolean;
  edit(id?: string): void;
  open(id: string): void;
  back(): void;
  commit(draft: ReadingDraft): boolean;
  remove(keyboard: boolean): boolean;
  close(): void;
  invalidate(): void;
}
export interface ReadingDialogHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface ReadingDialogRenderer {
  mount(hosts: ReadingDialogHosts, session: ReadingDialogSession): () => boolean;
  unmount(): void;
}
