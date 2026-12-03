import type { HqBridge } from '../../state/contracts';
import type { BoardsServices } from '../boards/services';

/** Only the commands and projections consumed by this feature and its children. */
export type NycServices = BoardsServices &
  Pick<HqBridge, 'attachNycPage' | 'getNycView' | 'nycViewAction' | 'openPageEditor' | 'subscribe'>;
