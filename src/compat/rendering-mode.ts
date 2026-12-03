/** Native comparison editors are available to development and regression tests only.
 * Production rollback uses a verified prior artifact at the same origin.
 */
export const comparisonRenderers = import.meta.env.DEV || import.meta.env.MODE === 'test';
/** Opaque Sandbox frames still use native preview hosts around the same React components. */
export const nativePreviewMarkup = comparisonRenderers || import.meta.env.HQ_SANDBOX === true;
