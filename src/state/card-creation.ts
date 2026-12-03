import type { SettingsOption, UpcomingSettings, UpcomingSources } from './card-settings';
import type { UpcomingControls } from './upcoming-filters';

/** Only a local draft exists until the native dialog submits successfully. */
export interface CardCreationDraft {
  type: string;
  title: string;
  width: string;
  tint: string;
  tab?: string;
  sources: UpcomingSources;
  days: number;
  checkInIds: string[];
}
export interface CardCreationSession {
  readonly opening: Readonly<{
    choices: readonly (SettingsOption & { readonly width: boolean; readonly wide: boolean })[];
    colors: readonly SettingsOption[];
    tabs: readonly SettingsOption[];
    selectedTab?: string;
    upcoming: UpcomingSettings;
    checkInOptions: readonly SettingsOption[];
  }>;
  describeUpcoming: UpcomingControls['describeUpcoming'];
  create(draft: CardCreationDraft): boolean;
  close(): void;
  invalidate(): void;
}
export interface CardCreationHosts {
  fields: HTMLElement;
  submit: HTMLButtonElement;
}
export interface CardCreationRenderer {
  mount(hosts: CardCreationHosts, session: CardCreationSession): () => boolean;
  unmount(): void;
}
