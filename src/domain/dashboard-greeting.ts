import { normalizeDisplayName } from './display-name.ts';

const greetings = [
  ['Still up?', 'Hello, night owl.', 'Go to sleep.', 'Welcome to the night shift.'],
  ['Good morning.', 'Morning.', 'Up bright and early?', 'Ready when you are.'],
  ['Good afternoon.', 'How’s your day going?', 'Hello there.', 'How’s it going?'],
  ['Good evening.', 'Evening.', 'How was your day?', 'Settling in for the evening?'],
] as const;

export function dashboardGreeting(now: Date, displayName: unknown): string {
  const hour = now.getHours();
  const period = hour < 5 ? 0 : hour < 12 ? 1 : hour < 18 ? 2 : 3;
  const options = greetings[period];

  // Shuffle by local date and time of day so the greeting stays put across renders and reloads.
  const date = now.getFullYear() * 372 + now.getMonth() * 31 + now.getDate();
  const seed = Math.imul(date * greetings.length + period, 0x45d9f3b);
  const greeting = options[((seed ^ (seed >>> 16)) >>> 0) % options.length];
  const name = normalizeDisplayName(displayName);
  return name ? greeting.slice(0, -1) + ', ' + name + greeting.slice(-1) : greeting;
}
