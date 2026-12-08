export type MusicDockAction =
  | 'focus-toggle'
  | 'expand'
  | 'settings'
  | 'notes'
  | 'task-source'
  | 'favorite'
  | 'background'
  | 'toggle'
  | 'previous'
  | 'next';
export interface MusicDockView {
  readonly open: boolean;
  readonly title: string;
  readonly secondary: string;
  readonly artwork: string;
  readonly message: string;
  readonly link: string;
  readonly action: string;
  readonly playing: boolean;
  readonly playDisabled: boolean;
  readonly skipVisible: boolean;
  readonly previousDisabled: boolean;
  readonly nextDisabled: boolean;
  readonly canConnect: boolean;
  readonly connected: boolean;
  readonly backgroundLabel: string;
  readonly backgroundVisible: boolean;
  readonly busy: boolean;
  readonly favorite: Readonly<{ visible: boolean; saved: boolean; hasCard: boolean }>;
  readonly task: Readonly<{
    visible: boolean;
    text: string;
    href: string;
    albumPosition: string;
    autoplayVisible: boolean;
    autoplayChecked: boolean;
    autoplayDisabled: boolean;
  }>;
  readonly progress: Readonly<{
    visible: boolean;
    disabled: boolean;
    max: number;
    value: number;
    percent: string;
    elapsed: string;
    duration: string;
    label: string;
  }>;
}
export interface MusicDockRenderer {
  render(host: HTMLElement, view: MusicDockView): void;
  unmount(): void;
}
