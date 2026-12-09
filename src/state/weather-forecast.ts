export interface ForecastDisplay {
  readonly symbol: string;
  readonly temperature: string;
  readonly condition: string;
  readonly clothingNote: string;
  readonly feelsLike: string | null;
  readonly high: string;
  readonly low: string;
  readonly hours: readonly Readonly<{
    time: string;
    label: string;
    condition: string;
    symbol: string;
    temperature: string;
    precipitation: string;
  }>[];
  readonly days: readonly Readonly<{
    date: string;
    label: string;
    condition: string;
    high: string;
    low: string;
    precipitation: string;
  }>[];
}
export interface WeatherForecastView {
  readonly title: string;
  readonly status: string;
  readonly detailedUrl: string;
  readonly forecast: ForecastDisplay | null;
}
export interface WeatherForecastRenderer {
  render(host: HTMLDialogElement, view: WeatherForecastView): void;
  unmount(): void;
}
