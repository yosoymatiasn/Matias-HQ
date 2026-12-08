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

function personSearchName(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g, ' ');
}

export function matchingPeople<T extends { name: string }>(people: readonly T[], query: string) {
  const needle = personSearchName(query);
  if (!needle) return [];
  return people.filter(({ name }) => personSearchName(name).includes(needle)).slice(0, 8);
}
