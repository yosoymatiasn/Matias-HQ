import type { CardBoardView } from './card-board';
import type { TopBarSnapshot, PortalTabsSnapshot } from './page-chrome';
import type { DashboardHeaderView } from './dashboard-header';
import type { DashboardGreeting } from '../domain/dashboard-greeting';
import type { PeopleViewTarget } from './people-view';
export interface PageContext {
  readonly home: boolean;
  readonly nyc: boolean;
  readonly id: string;
  readonly personId?: string;
  readonly title?: string;
  readonly areaPage: boolean;
}
export interface PageTarget {
  readonly route: string;
  readonly restoreId?: string;
}
export interface DashboardHeroView {
  readonly greeting: DashboardGreeting;
  readonly weatherNote: string;
  readonly starting: boolean;
}
export type DashboardHeroPatch = Partial<Pick<DashboardHeroView, 'greeting' | 'weatherNote'>>;
export interface PageView {
  readonly target: PageTarget;
  readonly topBar: TopBarSnapshot;
  readonly dashboardHeader?: DashboardHeaderView;
  readonly hero?: DashboardHeroView;
  readonly tabs: PortalTabsSnapshot | null;
  readonly people?: PeopleViewTarget;
  readonly board: CardBoardView | null;
  readonly boardClass: string;
  readonly spacing: string;
}
export interface PageRenderer {
  render(view: PageView): void;
  unmount(): void;
}
