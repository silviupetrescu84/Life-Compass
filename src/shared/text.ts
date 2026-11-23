const conjunction = new Intl.ListFormat('en', { type: 'conjunction' });

/** Items joined as in a sentence, such as "Love, Trust, and Honesty". */
export const formatList = (items: readonly string[]): string => conjunction.format(items);

export function countValues(count: number): string {
  return `${count} ${count === 1 ? 'value' : 'values'}`;
}
