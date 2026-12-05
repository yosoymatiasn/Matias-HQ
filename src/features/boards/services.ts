import type { HqBridge } from '../../state/contracts';
import type { CardsServices } from '../../components/cards/services';
import type { FocusServices } from '../focus/services';
import type { GalleryServices } from '../gallery/services';
import type { LinksServices } from '../links/services';
import type { MusicServices } from '../music/services';
import type { NotesServices } from '../notes/services';
import type { ReadingServices } from '../reading/services';
import type { RoutinesServices } from '../routines/services';
import type { TasksServices } from '../tasks/services';
import type { UpcomingServices } from '../upcoming/services';

/** Only the commands and projections consumed by this feature and its children. */
export type BoardsServices = CardsServices &
  FocusServices &
  GalleryServices &
  LinksServices &
  MusicServices &
  NotesServices &
  ReadingServices &
  RoutinesServices &
  TasksServices &
  UpcomingServices &
  Pick<
    HqBridge,
    | 'openPageEditor'
    | 'subscribe'
    | 'getCheckInCard'
    | 'checkInCardAction'
    | 'getMissingYesterdayCheckIns'
  >;
