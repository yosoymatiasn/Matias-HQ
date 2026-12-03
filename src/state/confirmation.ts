export interface ConfirmationView {
  readonly message: string;
  readonly action: string;
}
export interface ConfirmationRenderer {
  render(host: HTMLDialogElement, view: ConfirmationView): void;
  unmount(): void;
}
