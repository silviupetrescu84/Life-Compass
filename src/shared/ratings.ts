/** How well a value was lived: a whole number from 1 to 5. */
export const RATINGS = [1, 2, 3, 4, 5] as const;
export type Rating = (typeof RATINGS)[number];
export const MIN_RATING: Rating = RATINGS[0];
export const MAX_RATING: Rating = RATINGS[RATINGS.length - 1]!;

export function isRating(value: unknown): value is Rating {
  return (RATINGS as readonly unknown[]).includes(value);
}

/** The mean of some ratings, or undefined when there are none. */
export function averageRating(ratings: readonly number[]): number | undefined {
  return ratings.length === 0 ? undefined : ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
}
