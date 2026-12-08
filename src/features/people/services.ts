import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type PeopleServices = Pick<
  HqBridge,
  'addPersonFromDirectory' | 'removePersonFromDirectory' | 'getPeopleView' | 'subscribe'
>;
