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
