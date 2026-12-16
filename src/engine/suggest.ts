import {
  BULK_SIZES,
  DEEP_PROBE_BULK_SIZES,
  DROPPER_SIZES,
} from "./bands.js";
import { checkBuoyancy } from "./buoyancy.js";
import {
  DEFAULT_ALLOWANCE_G,
  OLIVETTE_CAPACITY_G,
  OLIVETTE_STEPS_G,
  SHALLOW_LETTER_BAN_MAX_G,
  STARTING_POINT_NOTE,
} from "./constants.js";
import { fillBudget, usesSizeHeavierThanNo8 } from "./fill.js";
import { fromMg, roundGrams, sumGrams, toMg } from "./grams.js";
import {
  placeBulkOnly,
  placeBulkPlusDroppers,
  placeOlivette,
  placeStrung,
} from "./place.js";
import { LETTER_SIZES, shotWeightG, type ShotSize } from "./shot-scale.js";
import type {
  FieldIssue,
  PatternId,
  Rig,
  SuggestionFlag,
  SuggestionResult,
} from "./types.js";
import { depthBand } from "./units.js";
import { validateRig } from "./validate.js";

export interface SuggestOptions {
  allowanceG?: number;
  /**
   * Olivette gram steps to choose from. Absent means the approved library
   * steps from 0.2 g to 12 g. Pass an empty list to refuse an olivette pick.
   */
  olivetteStepsG?: readonly number[];
}

function emptyResult(
  partial: Partial<SuggestionResult> & Pick<SuggestionResult, "errors" | "flags">,
): SuggestionResult {
  return {
    ok: false,
    pattern: partial.pattern ?? null,
    shot: [],
    capacityG: partial.capacityG ?? 0,
    allowanceG: partial.allowanceG ?? DEFAULT_ALLOWANCE_G,
    budgetG: partial.budgetG ?? 0,
    shotTotalG: 0,
    remainderG: partial.remainderG ?? 0,
    buoyancy: null,
    flags: partial.flags,
    errors: partial.errors,
    warnings: partial.warnings ?? [],
    note: STARTING_POINT_NOTE,
    ...(partial.rating ? { rating: partial.rating } : {}),
  };
}

function sortSizes(sizes: ShotSize[], order: "light-first" | "heavy-first"): ShotSize[] {
  return [...sizes].sort((a, b) => {
    const diff = shotWeightG(a) - shotWeightG(b);
    if (diff !== 0) return order === "light-first" ? diff : -diff;
    return a.localeCompare(b);
  });
}

function letterBanned(capacityG: number, band: ReturnType<typeof depthBand>): boolean {
  return band === "shallow" && capacityG <= SHALLOW_LETTER_BAN_MAX_G;
}

function withoutLetters(sizes: readonly ShotSize[], banned: boolean): ShotSize[] {
  if (!banned) return [...sizes];
  return sizes.filter((size) => !LETTER_SIZES.includes(size));
}

interface BulkPlan {
  dropperSize: ShotSize | null;
  dropperSizes: ShotSize[];
  bulkSizes: ShotSize[];
  totalMg: number;
}

function planBulkPlusDroppers(
  budgetMg: number,
  dropperCount: number,
  dropperSizes: readonly ShotSize[],
  bulkSizes: readonly ShotSize[],
): BulkPlan | null {
  let best: BulkPlan | null = null;

  const consider = (plan: BulkPlan) => {
    if (!best) {
      best = plan;
      return;
    }
    if (plan.totalMg !== best.totalMg) {
      if (plan.totalMg > best.totalMg) best = plan;
      return;
    }
    const planHasBulk = plan.bulkSizes.length > 0;
    const bestHasBulk = best.bulkSizes.length > 0;
    if (planHasBulk !== bestHasBulk) {
      if (planHasBulk) best = plan;
      return;
    }
    const planDropper = plan.dropperSize ? shotWeightG(plan.dropperSize) : 0;
    const bestDropper = best.dropperSize ? shotWeightG(best.dropperSize) : 0;
    // Prefer a dropper lighter than the bulk, then No. 10, then the larger dropper.
    const planBulkMin = plan.bulkSizes.reduce(
      (min, size) => Math.min(min, shotWeightG(size)),
      Number.POSITIVE_INFINITY,
    );
    const bestBulkMin = best.bulkSizes.reduce(
      (min, size) => Math.min(min, shotWeightG(size)),
      Number.POSITIVE_INFINITY,
    );
    const planLighter = planDropper > 0 && planDropper < planBulkMin;
    const bestLighter = bestDropper > 0 && bestDropper < bestBulkMin;
    if (planLighter !== bestLighter) {
      if (planLighter) best = plan;
      return;
    }
    if (plan.dropperSize === "No. 10" && best.dropperSize !== "No. 10") {
      best = plan;
      return;
    }
    if (best.dropperSize === "No. 10" && plan.dropperSize !== "No. 10") return;
    if (planDropper > bestDropper) best = plan;
  };

  for (const dropperSize of dropperSizes) {
    const dropperMg = toMg(shotWeightG(dropperSize)) * dropperCount;
    if (dropperMg > budgetMg) continue;
    const bulk = fillBudget(budgetMg - dropperMg, bulkSizes);
    consider({
      dropperSize,
      dropperSizes: Array.from({ length: dropperCount }, () => dropperSize),
      bulkSizes: sortSizes(bulk.sizes, "heavy-first"),
      totalMg: dropperMg + bulk.totalMg,
    });
  }

  return best;
}

function chooseOlivetteStep(budgetMg: number, steps: readonly number[], reservedMg: number): number | null {
  let chosen: number | null = null;
  for (const step of steps) {
    const mg = toMg(step);
    if (mg <= 0) continue;
    if (mg + reservedMg <= budgetMg && (chosen === null || mg > toMg(chosen))) chosen = step;
  }
  return chosen;
}

function finish(
  rig: Rig,
  pattern: PatternId,
  shot: SuggestionResult["shot"],
  budgetG: number,
  allowanceG: number,
  flags: SuggestionFlag[],
  warnings: FieldIssue[],
): SuggestionResult {
  const shotTotal = sumGrams(shot.map((item) => item.weightG));
  const remainderG = fromMg(toMg(budgetG) - toMg(shotTotal));
  return {
    ok: shot.length > 0,
    pattern,
    shot,
    capacityG: rig.float.capacityG,
    allowanceG,
    budgetG,
    shotTotalG: shotTotal,
    remainderG,
    buoyancy: checkBuoyancy(shot, rig.float.capacityG, allowanceG),
    flags,
    errors: shot.length > 0 ? [] : [{ field: "shot", message: "No shot could be placed within the budget." }],
    warnings,
    note: STARTING_POINT_NOTE,
    ...(rig.float.rating ? { rating: rig.float.rating } : {}),
  };
}

export function suggest(rig: Rig, options: SuggestOptions = {}): SuggestionResult {
  const allowanceG = options.allowanceG ?? rig.allowanceG ?? DEFAULT_ALLOWANCE_G;
  const validation = validateRig(rig);
  const capacityG = rig.float.capacityG;
  const flags: SuggestionFlag[] = [];

  if (!Number.isFinite(capacityG)) {
    flags.push({ code: "capacity-missing", message: "Float capacity is missing, so shot is not suggested." });
    return emptyResult({
      errors: validation.errors,
      warnings: validation.warnings,
      flags,
      allowanceG,
    });
  }

  const budgetG = fromMg(toMg(capacityG) - toMg(allowanceG));
  if (!validation.ok) {
    return emptyResult({
      errors: validation.errors,
      warnings: validation.warnings,
      flags,
      capacityG,
      allowanceG,
      budgetG,
      pattern: rig.suggestedPattern ?? (rig.pattern === "edited" ? null : rig.pattern),
    });
  }

  if (budgetG <= 0) {
    flags.push({
      code: "budget-too-small",
      message: "The shot budget is not greater than 0 g, so shot is not suggested.",
    });
    return emptyResult({
      errors: [{ field: "float.capacityG", message: "Shot budget must be greater than 0 g." }],
      warnings: validation.warnings,
      flags,
      capacityG,
      allowanceG,
      budgetG,
    });
  }

  const pattern = rig.suggestedPattern ?? (rig.pattern === "edited" ? undefined : rig.pattern);
  if (!pattern) {
    flags.push({ code: "no-pattern", message: "No pattern is picked, so shot is not suggested." });
    return emptyResult({
      errors: [{ field: "pattern", message: "Pick a pattern before suggesting shot." }],
      warnings: validation.warnings,
      flags,
      capacityG,
      allowanceG,
      budgetG,
    });
  }

  const band = depthBand(rig.depthMm);
  const budgetMg = toMg(budgetG);
  const banned = letterBanned(capacityG, band);
  const dropperSizes = withoutLetters(DROPPER_SIZES[band], banned);
  const bulkSizes = withoutLetters(BULK_SIZES[band], banned);
  const steps = options.olivetteStepsG ?? OLIVETTE_STEPS_G;

  if (pattern === "bulk-plus-droppers") {
    const count = rig.patternOptions.dropperCount;
    if (count === undefined || !Number.isInteger(count) || count < 1) {
      return emptyResult({
        errors: [{ field: "patternOptions.dropperCount", message: "Bulk plus droppers needs a dropper count of at least 1." }],
        warnings: validation.warnings,
        flags,
        capacityG,
        allowanceG,
        budgetG,
        pattern,
      });
    }
    const plan = planBulkPlusDroppers(budgetMg, count, dropperSizes, bulkSizes);
    if (!plan) {
      flags.push({ code: "budget-too-small", message: "The budget cannot hold the requested droppers." });
      return emptyResult({
        errors: [{ field: "patternOptions.dropperCount", message: "The budget cannot hold that many droppers." }],
        warnings: validation.warnings,
        flags,
        capacityG,
        allowanceG,
        budgetG,
        pattern,
      });
    }

    const probe = planBulkPlusDroppers(
      budgetMg,
      count,
      dropperSizes,
      withoutLetters(DEEP_PROBE_BULK_SIZES, banned),
    );
    const wantsOlivette =
      band === "deep" &&
      capacityG >= OLIVETTE_CAPACITY_G &&
      probe !== null &&
      usesSizeHeavierThanNo8(probe.bulkSizes);

    if (wantsOlivette) {
      flags.push({
        code: "bulk-placed-as-olivette",
        message: "On this deep rig the bulk would need shot larger than No. 8, so the bulk is an olivette.",
      });
      return suggestOlivetteBody(rig, pattern, budgetMg, budgetG, allowanceG, band, dropperSizes, steps, flags, validation.warnings, false);
    }

    const placed = placeBulkPlusDroppers({
      band,
      depthMm: rig.depthMm,
      dropperSizes: sortSizes(plan.dropperSizes, "light-first"),
      bulkSizes: plan.bulkSizes,
    });
    return finish(rig, pattern, placed.shot, budgetG, allowanceG, [...flags, ...placed.flags], validation.warnings);
  }

  if (pattern === "bulk-only") {
    const bulk = fillBudget(budgetMg, bulkSizes);
    const probe = fillBudget(budgetMg, withoutLetters(DEEP_PROBE_BULK_SIZES, banned));
    const wantsOlivette =
      band === "deep" && capacityG >= OLIVETTE_CAPACITY_G && usesSizeHeavierThanNo8(probe.sizes);
    if (wantsOlivette) {
      flags.push({
        code: "bulk-placed-as-olivette",
        message: "On this deep rig the bulk would need shot larger than No. 8, so the bulk is an olivette.",
      });
      return suggestOlivetteBody(rig, pattern, budgetMg, budgetG, allowanceG, band, dropperSizes, steps, flags, validation.warnings, false);
    }
    const placed = placeBulkOnly({
      band,
      depthMm: rig.depthMm,
      bulkSizes: sortSizes(bulk.sizes, "heavy-first"),
    });
    return finish(rig, pattern, placed.shot, budgetG, allowanceG, [...flags, ...placed.flags], validation.warnings);
  }

  if (pattern === "strung") {
    const fill = fillBudget(budgetMg, dropperSizes);
    const placed = placeStrung({
      depthMm: rig.depthMm,
      sizes: sortSizes(fill.sizes, "light-first"),
      ...(rig.patternOptions.strungGapMm !== undefined
        ? { gapMm: rig.patternOptions.strungGapMm }
        : {}),
    });
    return finish(rig, pattern, placed.shot, budgetG, allowanceG, [...flags, ...placed.flags], validation.warnings);
  }

  if (pattern === "olivette" || pattern === "locking-shot") {
    return suggestOlivetteBody(
      rig,
      pattern,
      budgetMg,
      budgetG,
      allowanceG,
      band,
      dropperSizes,
      steps,
      flags,
      validation.warnings,
      pattern === "locking-shot",
    );
  }

  return emptyResult({
    errors: [{ field: "pattern", message: "Unknown pattern." }],
    warnings: validation.warnings,
    flags,
    capacityG,
    allowanceG,
    budgetG,
  });
}

function suggestOlivetteBody(
  rig: Rig,
  pattern: PatternId,
  budgetMg: number,
  budgetG: number,
  allowanceG: number,
  band: ReturnType<typeof depthBand>,
  dropperSizes: readonly ShotSize[],
  steps: readonly number[],
  flags: SuggestionFlag[],
  warnings: FieldIssue[],
  locking: boolean,
): SuggestionResult {
  if (steps.length === 0) {
    flags.push({
      code: "olivette-steps-unavailable",
      message: "No olivette gram steps were supplied, so the engine cannot pick an olivette.",
    });
    return emptyResult({
      errors: [
        {
          field: "olivette",
          message: "An olivette gram cannot be chosen without olivette steps.",
        },
      ],
      warnings,
      flags,
      capacityG: rig.float.capacityG,
      allowanceG,
      budgetG,
      pattern,
      remainderG: budgetG,
    });
  }

  const lockingMg = locking ? toMg(shotWeightG("No. 10")) * 2 : 0;
  const marking = chooseOlivetteStep(budgetMg, steps, lockingMg);
  if (marking === null) {
    return emptyResult({
      errors: [{ field: "olivette", message: "No olivette step fits at or under the budget." }],
      warnings,
      flags,
      capacityG: rig.float.capacityG,
      allowanceG,
      budgetG,
      pattern,
      remainderG: budgetG,
    });
  }

  const remainingMg = budgetMg - toMg(marking) - lockingMg;
  let dropperShotSizes: ShotSize[] = [];
  if (remainingMg > 0) {
    const choice = rig.patternOptions.droppersBelowOlivette;
    if (choice === undefined) {
      flags.push({
        code: "dropper-choice-required",
        message: "Budget remains after the olivette. Choose whether droppers sit below it.",
      });
      return emptyResult({
        errors: [
          {
            field: "patternOptions.droppersBelowOlivette",
            message: "Choose whether droppers sit below the olivette.",
          },
        ],
        warnings,
        flags,
        capacityG: rig.float.capacityG,
        allowanceG,
        budgetG,
        pattern,
        remainderG: fromMg(remainingMg),
      });
    }
    if (choice) {
      const count = rig.patternOptions.dropperCount;
      if (count === undefined || !Number.isInteger(count) || count < 1) {
        return emptyResult({
          errors: [
            {
              field: "patternOptions.dropperCount",
              message: "Droppers below an olivette need a dropper count of at least 1.",
            },
          ],
          warnings,
          flags,
          capacityG: rig.float.capacityG,
          allowanceG,
          budgetG,
          pattern,
        });
      }
      let bestSize: ShotSize | null = null;
      let bestTotal = -1;
      for (const size of dropperSizes) {
        const total = toMg(shotWeightG(size)) * count;
        if (total <= remainingMg && total > bestTotal) {
          bestTotal = total;
          bestSize = size;
        }
      }
      if (bestSize) dropperShotSizes = Array.from({ length: count }, () => bestSize);
    }
  }

  const placed = placeOlivette({
    band,
    depthMm: rig.depthMm,
    markingG: marking,
    dropperSizes: dropperShotSizes,
    locking,
  });
  return finish(rig, pattern, placed.shot, budgetG, allowanceG, [...flags, ...placed.flags], warnings);
}

export function applySuggestion(rig: Rig, suggestion: SuggestionResult): Rig {
  if (!suggestion.ok || !suggestion.pattern) return rig;
  return {
    ...rig,
    pattern: suggestion.pattern,
    suggestedPattern: suggestion.pattern,
    shot: suggestion.shot.map((item) => ({ ...item })),
    suggestedShot: suggestion.shot.map((item) => ({ ...item })),
    manualOverride: false,
    allowanceG: suggestion.allowanceG,
  };
}

export function budgetFor(capacityG: number, allowanceG = DEFAULT_ALLOWANCE_G): number {
  return roundGrams(capacityG - allowanceG);
}
