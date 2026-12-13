import { CHART_SIZES, CHART_WEIGHTS_G, type ChartSize } from "./shot-scale.js";
import { fromMg, toMg } from "./grams.js";
import type { PatternId, ScoreResult, Verdict } from "./types.js";

const STEP_WEIGHTS_MG: number[] = [];
for (let i = 1; i < CHART_SIZES.length; i += 1) {
  const smaller = CHART_SIZES[i - 1] as ChartSize;
  const larger = CHART_SIZES[i] as ChartSize;
  STEP_WEIGHTS_MG.push(toMg(CHART_WEIGHTS_G[larger]) - toMg(CHART_WEIGHTS_G[smaller]));
}

/**
 * Chart-step walk from the specification.
 * D of 0 is within one size step. Otherwise count steps from No. 13 until
 * the running total of step weights is at least D.
 */
export function sizeStepsForDifference(differenceG: number): number {
  const dMg = Math.abs(toMg(differenceG));
  if (dMg === 0) return 0;
  let run = 0;
  let steps = 0;
  for (const step of STEP_WEIGHTS_MG) {
    run += step;
    steps += 1;
    if (run >= dMg) return steps;
  }
  return steps + 1;
}

export function normalisePattern(pattern: string): PatternId | null {
  const key = pattern.trim().toLowerCase().replace(/[_+]/g, " ").replace(/\s+/g, " ");
  if (key === "bulk and droppers" || key === "bulk plus droppers" || key === "bulk-plus-droppers") {
    return "bulk-plus-droppers";
  }
  if (key === "bulk only" || key === "bulk-only") return "bulk-only";
  if (key === "strung" || key === "strung shot") return "strung";
  if (
    key === "olivette" ||
    key === "olivette and droppers" ||
    key === "olivette plus droppers"
  ) {
    return "olivette";
  }
  if (key === "locking shot" || key === "locking-shot" || key === "locking shot and droppers") {
    return "locking-shot";
  }
  return null;
}

export function scoreSuggestion(input: {
  recordedPattern: string;
  suggestedPattern: string | null;
  recordedTotalG: number;
  suggestedTotalG: number;
  unscoredReason?: string;
}): ScoreResult {
  const gramDifferenceG = fromMg(Math.abs(toMg(input.suggestedTotalG) - toMg(input.recordedTotalG)));
  const sizeSteps = sizeStepsForDifference(gramDifferenceG);
  if (input.unscoredReason) {
    return {
      verdict: "unscored",
      patternMatch: false,
      gramDifferenceG,
      sizeSteps,
      reason: input.unscoredReason,
    };
  }
  const recorded = normalisePattern(input.recordedPattern);
  const suggested = input.suggestedPattern ? normalisePattern(input.suggestedPattern) : null;
  const patternMatch = recorded !== null && recorded === suggested;
  let verdict: Verdict;
  let reason: string;
  if (!patternMatch) {
    verdict = "miss";
    reason = "different pattern";
  } else if (sizeSteps <= 1) {
    verdict = "match";
    reason = "same pattern, total within one size step";
  } else if (sizeSteps <= 2) {
    verdict = "near-match";
    reason = "same pattern, total within two size steps";
  } else {
    verdict = "miss";
    reason = "total outside two size steps";
  }
  return { verdict, patternMatch, gramDifferenceG, sizeSteps, reason };
}

export function chartStepWeightsG(): number[] {
  return STEP_WEIGHTS_MG.map((mg) => mg / 1000);
}
