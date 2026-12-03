import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type CardsServices = Pick<
  HqBridge,
  | 'addCardPhoto'
  | 'attachTitleEdit'
  | 'finishTitleEdit'
  | 'getCardHeader'
  | 'openCardSettings'
  | 'openRoutineSchedule'
  | 'renameCard'
  | 'subscribe'
>;
