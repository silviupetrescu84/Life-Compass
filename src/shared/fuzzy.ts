// Helpers for forgiving text search: words compared without case or accents, and how far apart two words are.

/** A text in lower case, without accents. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** The words of a text in lower case, without accents or punctuation, such as ["cafe", "s", "open"]. */
export function searchWords(text: string): string[] {
  return plain(text)
    .split(/[^\p{Letter}\p{Number}]+/u)
    .filter((word) => word !== '');
}

/**
 * The words of a text as searchWords finds them, and each hyphenated word also joined up, such as "selfcare"
 * for "self-care", so it is found however it is typed.
 */
export function indexWords(text: string): string[] {
  const joined = [...plain(text).matchAll(/[\p{Letter}\p{Number}]+(?:-[\p{Letter}\p{Number}]+)+/gu)].map(([word]) =>
    word.replaceAll('-', ''),
  );
  return [...searchWords(text), ...joined];
}

/**
 * How many single-letter changes turn `a` into `b`: adding, removing, or replacing a letter, or swapping two
 * letters side by side. Counting stops past `limit`, returning limit + 1, since only close words matter.
 */
export function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  // Rows of the table of distances between the first letters of a and of b. Every index read is within its
  // row, hence the non-null assertions.
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let distance = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        distance = Math.min(distance, beforeLast[j - 2]! + 1);
      }
      row.push(distance);
    }
    if (Math.min(...row) > limit) return limit + 1;
    beforeLast = last;
    last = row;
  }
  return Math.min(last[b.length]!, limit + 1);
}
