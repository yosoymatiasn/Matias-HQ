export interface MusicSettingsDraft {
  background: string;
  clientId: string;
}
export interface MusicSettingsOpening {
  readonly initial: Readonly<MusicSettingsDraft>;
  readonly supported: boolean;
  readonly connected: boolean;
  readonly redirect: string;
  readonly connectionLabel: string;
  readonly connectLabel: string;
}
export interface MusicSettingsSession {
  readonly opening: MusicSettingsOpening;
  submit(
    action: 'save' | 'connect',
    draft: MusicSettingsDraft,
  ): Promise<{ ok: boolean; error?: string }>;
  copyRedirect(): Promise<string | undefined>;
  disconnect(): void;
  invalidate(): void;
}
export interface MusicSettingsRenderer {
  mount(host: HTMLDialogElement, session: MusicSettingsSession): void;
  unmount(): void;
}
