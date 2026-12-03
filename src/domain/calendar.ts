/** HQ's browser-local day, deliberately distinct from NYC event time zones. */
export const day = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Calendar arithmetic uses UTC noon so local daylight-saving transitions cannot skip dates. */
export function localDateOffset(date: string, offset: number): string {
  const calendar = new Date(date + 'T12:00:00Z');
  calendar.setUTCDate(calendar.getUTCDate() + offset);
  return calendar.toISOString().slice(0, 10);
}
