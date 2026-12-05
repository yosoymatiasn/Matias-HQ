export interface MediaLibraryPhoto {
  readonly id: string;
  readonly image: string;
  readonly title: string;
  readonly inUse: boolean;
}
export interface MediaLibrarySession {
  readonly photos: readonly MediaLibraryPhoto[];
  upload(file: File): Promise<Readonly<{ error: string }> | undefined>;
  remove(id: string): Promise<void>;
  close(): void;
  invalidate(): void;
}
export interface MediaLibraryRenderer {
  mount(host: HTMLElement, session: MediaLibrarySession, focusUpload: boolean): void;
  unmount(): void;
}
