import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type SidebarServices = Pick<
  HqBridge,
  | 'exportBackup'
  | 'getSidebar'
  | 'importBackup'
  | 'openSidebarEditor'
  | 'subscribe'
  | 'toggleSidebarGroup'
  | 'toggleSidebarPin'
>;
