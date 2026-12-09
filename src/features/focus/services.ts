import type { HqBridge } from '../../state/contracts';
import type { ActionsServices } from '../actions/services';

/** Only the commands and projections consumed by this feature and its children. */
export type FocusServices = ActionsServices &
  Pick<
    HqBridge,
    | 'flushFocusIntention'
    | 'focusRowAction'
    | 'getFocusPanel'
    | 'getFocusRow'
    | 'getMissingYesterdayCheckIns'
    | 'openFocusPicker'
    | 'subscribe'
    | 'updateFocusIntention'
  >;
