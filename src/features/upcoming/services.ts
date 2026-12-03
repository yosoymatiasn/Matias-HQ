import type { HqBridge } from '../../state/contracts';
import type { ActionsServices } from '../actions/services';

/** Only the commands and projections consumed by this feature and its children. */
export type UpcomingServices = ActionsServices &
  Pick<HqBridge, 'getUpcomingView' | 'openUpcomingFilters' | 'subscribe'>;
