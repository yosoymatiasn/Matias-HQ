export interface WeatherLocationsView {
  readonly status: string;
  readonly matches: readonly Readonly<{
    index: number;
    name: string;
    region: string;
    saved: boolean;
    label: string;
  }>[];
  readonly saved: readonly Readonly<{
    key: string;
    name: string;
    region: string;
    fullName: string;
    isDefault: boolean;
    offsetLabel: string;
    hint: string;
    temperature: string;
    condition: string;
  }>[];
}
export interface WeatherLocationsSession {
  refresh(): boolean;
  queryChanged(): void;
  search(city: string): Promise<void>;
  save(index: number): boolean;
  remove(key: string): void;
  open(key: string): void;
  move(source: string, target: string, focus?: boolean): void;
  invalidate(): void;
}
export interface WeatherLocationsRenderer {
  render(
    host: HTMLDialogElement,
    session: WeatherLocationsSession,
    view: WeatherLocationsView,
  ): void;
  unmount(): void;
}
