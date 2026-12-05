import type { CardSource } from '../domain/cards';
import type { CheckInStreak } from '../domain/check-ins';
import type { HistoryTarget } from './history-view';
import type { FocusPanelTarget } from './focus-panel';
import type { UpcomingViewTarget } from './upcoming-view';

/** Placement is separate from source identity, including Dashboard pins. */
export interface BoardCardView {
  readonly kind:
    | 'notes'
    | 'links'
    | 'reading'
    | 'tasks'
    | 'routine'
    | 'photos'
    | 'upcoming'
    | 'music-favorites'
    | 'check-ins';
  readonly source: CardSource;
  readonly restoreId?: string;
  readonly placementId: string;
  readonly column?: 'left' | 'right';
  readonly pinId?: string;
  readonly className: string;
  readonly tint?: string;
  readonly half: boolean;
  readonly wide: boolean;
  readonly compact: boolean;
  readonly fill: boolean;
  readonly spanish: boolean;
  readonly defaultReadingTint: boolean;
  readonly transferable: boolean;
  readonly completedExpanded: boolean;
  readonly scheduled: boolean;
  readonly availability: boolean;
  readonly hidden: boolean;
  readonly sharedPhotoId?: string;
  readonly upcoming: UpcomingViewTarget;
}
export interface BoardFocusView {
  readonly kind: 'focus';
  readonly placementId: 'dashboard:focus';
  readonly target: FocusPanelTarget;
}
export interface CardBoardView {
  readonly ownerId: string;
  readonly now: string;
  readonly cards: readonly (BoardCardView | BoardFocusView)[];
}

export type CheckInCardRow = Omit<CheckInStreak, 'recent'> & {
  readonly recent: readonly (CheckInStreak['recent'][number] & {
    readonly value?: boolean;
    readonly note: string;
  })[];
};
export interface CheckInCardSnapshot extends HistoryTarget {
  readonly rows: readonly CheckInCardRow[];
  readonly hasCheckIn: boolean;
  readonly paused: boolean;
}
