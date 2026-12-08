import { normalizeSearchText } from './search-text';

export const personDetailLabels = {
  birthday: 'Birthday',
  basedIn: 'Location',
  connection: 'How you know them',
} as const;

export type PersonDetail = keyof typeof personDetailLabels;
export type PersonTextDetail = Exclude<PersonDetail, 'birthday'>;

export const personDetailKeys = Object.keys(personDetailLabels) as PersonDetail[];
export const personTextDetailLimits = { basedIn: 120, connection: 160 } as const;

export function personDetailsSummary(count: number) {
  return count ? `${count} added` : '';
}

export function personSearchText(value: string) {
  return normalizeSearchText(value.normalize('NFKC')).replace(/\s+/g, ' ');
}

export function matchingPeople<T extends { name: string }>(people: readonly T[], query: string) {
  const needle = personSearchText(query);
  if (!needle) return [];
  const exact: T[] = [];
  const partial: T[] = [];
  for (const person of people) {
    const text = personSearchText(person.name);
    if (text === needle) exact.push(person);
    else if (text.includes(needle)) partial.push(person);
  }
  return [...exact, ...partial].slice(0, 8);
}
