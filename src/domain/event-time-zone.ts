export const legacyEventTimeZone = 'America/New_York';

const knownZones = new Set([legacyEventTimeZone, 'UTC']);

export function isEventTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[\w+-]+(?:\/[\w+-]+)*$/.test(value) || value.length > 64)
    return false;
  if (knownZones.has(value)) return true;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    knownZones.add(value);
    return true;
  } catch {
    return false;
  }
}

export function eventTimeZone(value: unknown): string {
  return isEventTimeZone(value) ? value : legacyEventTimeZone;
}

export function browserEventTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || legacyEventTimeZone;
}
