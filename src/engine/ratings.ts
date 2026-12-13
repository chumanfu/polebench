/** Decided 4x-style display figures. One gram value per rating. */
export const RATING_GRAMS: Readonly<Record<string, number>> = {
  "3x10": 0.1,
  "4x8": 0.08,
  "4x10": 0.15,
  "4x12": 0.2,
  "4x14": 0.4,
  "4x16": 0.5,
  "4x18": 0.75,
  "4x20": 1,
  "5x20": 1.25,
  "6x20": 1.5,
};

export type RatingResolution =
  | { status: "grams"; capacityG: number; rating?: string; source: "grams" | "rating" }
  | { status: "needs-grams"; rating: string; message: string }
  | { status: "missing"; message: string };

export function normaliseRating(rating: string): string {
  return rating.trim().toLowerCase().replace(/×/g, "x").replace(/\s+/g, "");
}

/**
 * Resolve a float capacity.
 * A gram marking wins when one is given. A rating in the table converts to
 * the single decided figure. Any other rating is not converted: the angler
 * must enter the grams printed on the float, or the grams they shot it to.
 */
export function resolveCapacity(input: {
  capacityG?: number;
  rating?: string;
}): RatingResolution {
  const rating = input.rating?.trim() ? normaliseRating(input.rating) : undefined;
  if (input.capacityG !== undefined && Number.isFinite(input.capacityG)) {
    return rating
      ? { status: "grams", capacityG: input.capacityG, rating, source: "grams" }
      : { status: "grams", capacityG: input.capacityG, source: "grams" };
  }
  if (!rating) {
    return { status: "missing", message: "Float capacity in grams is required." };
  }
  const grams = RATING_GRAMS[rating];
  if (grams === undefined) {
    return {
      status: "needs-grams",
      rating,
      message:
        "This rating is not in the conversion table. Enter the grams printed on the float, or the grams you shot it to.",
    };
  }
  return { status: "grams", capacityG: grams, rating, source: "rating" };
}
