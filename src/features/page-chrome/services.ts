import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type PageChromeServices = Pick<
  HqBridge,
  | 'attachDashboardHeader'
  | 'attachDashboardHero'
  | 'exportBackup'
  | 'getAccountMenuName'
  | 'importBackup'
  | 'openPageEditor'
  | 'portalTabAction'
  | 'readDashboardHeader'
  | 'renamePortalTab'
  | 'restoreDashboardHeader'
  | 'subscribe'
  | 'topBarAction'
>;
