import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type ActionsServices = Pick<
  HqBridge,
  | 'actionButton'
  | 'attachActionTextEdit'
  | 'commitActionText'
  | 'completeAction'
  | 'finishActionTextEdit'
  | 'getActionButtons'
  | 'getActionMusic'
  | 'getActionRow'
  | 'getActionText'
  | 'getCompletion'
  | 'openActionDate'
  | 'subscribe'
  | 'subscribeActionMusic'
>;
