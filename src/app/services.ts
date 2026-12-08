import type { HelpServices } from '../features/help/HelpPage';
import type { BoardsServices } from '../features/boards/services';
import type { NycServices } from '../features/nyc/services';
import type { PageChromeServices } from '../features/page-chrome/services';
import type { PeopleServices } from '../features/people/services';

/** Only the commands and projections consumed by this feature and its children. */
export type AppServices = BoardsServices &
  NycServices &
  PageChromeServices &
  PeopleServices &
  HelpServices;
