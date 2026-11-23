/**
 * Numbers from 0 to 1 that look random but always come out the same for the same seed, so a choice made
 * from them, such as the day's actions, is the same every time the app works it out. Not for security.
 */
export function seededRandom(seed: string): () => number {
  // FNV-1a turns the seed into 32 bits; Mulberry32 then makes a sequence from them.
  let state = 0x811c9dc5;
  for (const character of seed) state = Math.imul(state ^ character.codePointAt(0)!, 0x01000193);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** `count` different items from `items`, picked with `random`, in the order picked. */
export function pick<T>(items: readonly T[], count: number, random: () => number): T[] {
  const remaining = [...items];
  return Array.from(
    { length: Math.min(count, remaining.length) },
    () => remaining.splice(Math.floor(random() * remaining.length), 1)[0]!,
  );
}
