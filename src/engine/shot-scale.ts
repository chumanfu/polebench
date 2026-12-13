/**
 * Standard shot weights. Until the owner corrects the starter library, the
 * engine uses the "chart weight used here" column.
 *
 * No. 5 is on the scoring chart only. It is not a size the engine places.
 * No. 14 stays out until a weight is supplied.
 */
export const SHOT_WEIGHTS_G = {
  SSG: 1.6,
  AAA: 0.8,
  BB: 0.4,
  "No. 1": 0.3,
  "No. 3": 0.25,
  "No. 4": 0.2,
  "No. 6": 0.1,
  "No. 8": 0.06,
  "No. 9": 0.05,
  "No. 10": 0.04,
  "No. 11": 0.03,
  "No. 12": 0.02,
  "No. 13": 0.01,
} as const;

export type ShotSize = keyof typeof SHOT_WEIGHTS_G;

export const SHOT_SIZES = Object.keys(SHOT_WEIGHTS_G) as ShotSize[];

/** Scoring chart, smallest to largest. Includes No. 5 from the library draft. */
export const CHART_SIZES = [
  "No. 13",
  "No. 12",
  "No. 11",
  "No. 10",
  "No. 9",
  "No. 8",
  "No. 6",
  "No. 5",
  "No. 4",
  "No. 3",
  "No. 1",
  "BB",
  "AAA",
  "SSG",
] as const;

export type ChartSize = (typeof CHART_SIZES)[number];

export const CHART_WEIGHTS_G: Record<ChartSize, number> = {
  "No. 13": 0.01,
  "No. 12": 0.02,
  "No. 11": 0.03,
  "No. 10": 0.04,
  "No. 9": 0.05,
  "No. 8": 0.06,
  "No. 6": 0.1,
  "No. 5": 0.15,
  "No. 4": 0.2,
  "No. 3": 0.25,
  "No. 1": 0.3,
  BB: 0.4,
  AAA: 0.8,
  SSG: 1.6,
};

export function isShotSize(value: string): value is ShotSize {
  return Object.prototype.hasOwnProperty.call(SHOT_WEIGHTS_G, value);
}

export function shotWeightG(size: ShotSize): number {
  return SHOT_WEIGHTS_G[size];
}

export function chartWeightG(size: ChartSize): number {
  return CHART_WEIGHTS_G[size];
}

/** Sizes heavier than No. 8, which a deep rig does not use as shot. */
export function heavierThanNo8(size: ShotSize): boolean {
  return SHOT_WEIGHTS_G[size] > SHOT_WEIGHTS_G["No. 8"];
}

export const LETTER_SIZES: readonly ShotSize[] = ["SSG", "AAA", "BB"];
