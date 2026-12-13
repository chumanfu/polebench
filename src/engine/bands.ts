import type { DepthBand } from "./types.js";
import type { ShotSize } from "./shot-scale.js";

export const DROPPER_SIZES: Record<DepthBand, readonly ShotSize[]> = {
  shallow: ["No. 8", "No. 9", "No. 10", "No. 11", "No. 12", "No. 13"],
  deck: ["No. 8", "No. 9", "No. 10", "No. 11"],
  deep: ["No. 8", "No. 9", "No. 10", "No. 11"],
};

/**
 * Bulk sizes the suggestion may stack.
 * Deck bulk is No. 8, No. 6 and No. 4. BB is not on the deck list.
 * Deep bulk is No. 8 or smaller. Letter shot is not a shallow bulk size.
 */
export const BULK_SIZES: Record<DepthBand, readonly ShotSize[]> = {
  shallow: ["No. 8", "No. 6"],
  deck: ["No. 8", "No. 6", "No. 4"],
  deep: ["No. 8", "No. 9", "No. 10", "No. 11", "No. 12", "No. 13"],
};

/** Sizes used only to decide whether a deep bulk would want shot larger than No. 8. */
export const DEEP_PROBE_BULK_SIZES: readonly ShotSize[] = ["No. 8", "No. 6", "No. 4"];
