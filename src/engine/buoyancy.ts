import { COCKED_TOLERANCE_G } from "./constants.js";
import { fromMg, sumGrams, toMg } from "./grams.js";
import type { BuoyancyResult, ShotItem } from "./types.js";

export function shotTotalG(shot: readonly ShotItem[]): number {
  return sumGrams(shot.map((item) => item.weightG));
}

/**
 * Load is shot total plus the allowance the rig was built with.
 * Position does not enter the check. No shot is sitting high.
 */
export function checkBuoyancy(
  shot: readonly ShotItem[],
  capacityG: number,
  allowanceG: number,
): BuoyancyResult {
  const total = shotTotalG(shot);
  const loadG = fromMg(toMg(total) + toMg(allowanceG));
  const differenceG = fromMg(toMg(loadG) - toMg(capacityG));
  const toleranceMg = toMg(COCKED_TOLERANCE_G);
  const differenceMg = toMg(differenceG);

  let state: BuoyancyResult["state"];
  if (shot.length === 0) state = "sitting-high";
  else if (Math.abs(differenceMg) <= toleranceMg) state = "cocked";
  else if (differenceMg < -toleranceMg) state = "sitting-high";
  else state = "sitting-low";

  return {
    shotTotalG: total,
    allowanceG,
    loadG,
    capacityG,
    differenceG,
    state,
    gramsShortG: state === "sitting-high" ? fromMg(-differenceMg) : 0,
    gramsOverG: state === "sitting-low" ? differenceMg / 1000 : 0,
  };
}
