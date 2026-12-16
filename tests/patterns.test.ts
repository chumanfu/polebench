import { describe, expect, it } from "vitest";
import {
  BULK_ANCHOR_MM,
  DEFAULT_STRUNG_GAP_MM,
  LOWEST_SHOT_MM,
  applySuggestion,
  suggest,
} from "../src/engine/index.js";
import { feetInchesToMm, inchesToMm } from "../src/engine/units.js";
import { rig } from "./helpers.js";

function suggested(overrides: Parameters<typeof rig>[0] = {}) {
  const current = rig(overrides);
  return { current, result: suggest(current) };
}

describe("bulk plus droppers", () => {
  it("places the lowest dropper 4 in from the hook and stays at or under the budget", () => {
    const { result } = suggested({
      depthMm: feetInchesToMm(4, 6),
      pattern: "bulk-plus-droppers",
      patternOptions: { dropperCount: 2 },
      float: { source: "manual", capacityG: 0.4 },
    });
    expect(result.ok).toBe(true);
    expect(result.pattern).toBe("bulk-plus-droppers");
    const droppers = result.shot.filter((item) => item.group === "dropper");
    const bulk = result.shot.filter((item) => item.group === "bulk");
    expect(droppers).toHaveLength(2);
    expect(droppers[0]?.positionMm).toBeCloseTo(LOWEST_SHOT_MM, 5);
    expect(droppers[1]?.positionMm).toBeCloseTo(LOWEST_SHOT_MM + inchesToMm(5), 5);
    expect(bulk.length).toBeGreaterThan(0);
    expect(bulk[0]?.positionMm).toBeCloseTo(BULK_ANCHOR_MM, 5);
    expect(result.shotTotalG).toBeLessThanOrEqual(result.budgetG);
    expect(result.remainderG).toBeGreaterThanOrEqual(0);
    expect(result.shot.every((item) => item.positionMm > 0 && item.positionMm <= feetInchesToMm(4, 6))).toBe(true);
  });

  it("uses shallow dropper spacing under 3 ft", () => {
    const { result } = suggested({
      depthMm: feetInchesToMm(2, 0),
      float: { source: "manual", capacityG: 0.2 },
      patternOptions: { dropperCount: 2 },
    });
    const droppers = result.shot.filter((item) => item.group === "dropper");
    expect(droppers[1]!.positionMm - droppers[0]!.positionMm).toBeCloseTo(inchesToMm(4), 5);
    const bulk = result.shot.filter((item) => item.group === "bulk");
    expect(bulk[0]!.positionMm).toBeCloseTo(droppers[1]!.positionMm + inchesToMm(4), 5);
  });

  it("compresses and flags a short depth", () => {
    const { result } = suggested({
      depthMm: inchesToMm(8),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.12 },
      },
      patternOptions: { dropperCount: 3 },
      float: { source: "manual", capacityG: 0.3 },
    });
    expect(result.ok).toBe(true);
    expect(result.flags.some((flag) => flag.code === "spacing-compressed")).toBe(true);
    expect(result.shot.every((item) => item.positionMm <= inchesToMm(8))).toBe(true);
  });
});

describe("bulk only", () => {
  it("stacks every shot and sits the deck bulk about 12 in from the hook", () => {
    const { result } = suggested({
      pattern: "bulk-only",
      patternOptions: {},
      depthMm: feetInchesToMm(5, 0),
      float: { source: "manual", capacityG: 0.6 },
    });
    expect(result.ok).toBe(true);
    expect(result.shot.every((item) => item.group === "bulk")).toBe(true);
    expect(result.shot[0]?.positionMm).toBeCloseTo(BULK_ANCHOR_MM, 5);
    expect(result.shotTotalG).toBeLessThanOrEqual(result.budgetG);
  });

  it("does not switch to bulk only when spacing is tight", () => {
    const { result } = suggested({
      pattern: "bulk-plus-droppers",
      patternOptions: { dropperCount: 2 },
      depthMm: inchesToMm(10),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.12 },
      },
    });
    expect(result.pattern).toBe("bulk-plus-droppers");
    expect(result.shot.some((item) => item.group === "dropper")).toBe(true);
  });
});

describe("strung", () => {
  it("puts the lowest shot 4 in above the hook and uses the default 2 in gap", () => {
    const { result } = suggested({
      pattern: "strung",
      patternOptions: {},
      depthMm: feetInchesToMm(5, 0),
      float: { source: "manual", capacityG: 0.3 },
    });
    expect(result.ok).toBe(true);
    expect(result.shot.length).toBeGreaterThan(1);
    expect(result.shot[0]?.positionMm).toBeCloseTo(LOWEST_SHOT_MM, 5);
    expect(result.shot[1]!.positionMm - result.shot[0]!.positionMm).toBeCloseTo(DEFAULT_STRUNG_GAP_MM, 5);
    expect(result.shot.every((item) => item.group === "strung")).toBe(true);
    const allowed = new Set(["No. 8", "No. 9", "No. 10", "No. 11"]);
    expect(result.shot.every((item) => item.size && allowed.has(item.size))).toBe(true);
  });

  it("uses the gap the angler set", () => {
    const { result } = suggested({
      pattern: "strung",
      patternOptions: { strungGapMm: inchesToMm(3) },
      depthMm: feetInchesToMm(6, 0),
      float: { source: "manual", capacityG: 0.2 },
    });
    expect(result.shot[1]!.positionMm - result.shot[0]!.positionMm).toBeCloseTo(inchesToMm(3), 5);
  });

  it("compresses a strung gap that the depth cannot hold", () => {
    const { result } = suggested({
      pattern: "strung",
      patternOptions: { strungGapMm: inchesToMm(4) },
      depthMm: inchesToMm(8),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.1 },
      },
      float: { source: "manual", capacityG: 0.4 },
    });
    expect(result.flags.some((flag) => flag.code === "spacing-compressed")).toBe(true);
    expect(result.shot.every((item) => item.positionMm <= inchesToMm(8))).toBe(true);
    expect(result.shot[0]?.positionMm).toBeCloseTo(LOWEST_SHOT_MM, 5);
  });
});

describe("olivette and locking shot", () => {
  const steps = [0.2, 0.4, 0.6, 0.8, 1.0, 1.25];

  it("refuses an olivette when an empty step list is supplied", () => {
    const current = rig({
      pattern: "olivette",
      patternOptions: { droppersBelowOlivette: false },
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 1.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    const result = suggest(current, { olivetteStepsG: [] });
    expect(result.ok).toBe(false);
    expect(result.shot).toHaveLength(0);
    expect(result.flags.some((flag) => flag.code === "olivette-steps-unavailable")).toBe(true);
    expect(result.budgetG).toBeCloseTo(1.48, 6);
  });

  it("uses the approved library olivette steps when none are passed", () => {
    const { result } = suggested({
      pattern: "olivette",
      patternOptions: { droppersBelowOlivette: false },
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 1.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    expect(result.ok).toBe(true);
    expect(result.shot.find((item) => item.group === "olivette")?.olivetteMarkingG).toBe(1.25);
  });

  it("places an olivette about 12 in from the hook when steps are supplied", () => {
    const current = rig({
      pattern: "olivette",
      patternOptions: { droppersBelowOlivette: false },
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 1.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    const result = suggest(current, { olivetteStepsG: steps });
    expect(result.ok).toBe(true);
    const olivette = result.shot.find((item) => item.group === "olivette");
    expect(olivette?.positionMm).toBeCloseTo(BULK_ANCHOR_MM, 5);
    expect(olivette?.olivetteMarkingG).toBe(1.25);
    expect(result.shot.some((item) => item.group === "dropper")).toBe(false);
    expect(result.shotTotalG).toBeLessThanOrEqual(result.budgetG);
  });

  it("adds droppers below the olivette only when chosen", () => {
    const current = rig({
      pattern: "olivette",
      patternOptions: { droppersBelowOlivette: true, dropperCount: 2 },
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 1.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    const result = suggest(current, { olivetteStepsG: steps });
    expect(result.shot.filter((item) => item.group === "dropper")).toHaveLength(2);
    expect(result.shot.find((item) => item.group === "olivette")?.positionMm).toBeCloseTo(BULK_ANCHOR_MM, 5);
  });

  it("places one No. 10 above and one below a locking-shot olivette", () => {
    const current = rig({
      pattern: "locking-shot",
      patternOptions: { droppersBelowOlivette: false },
      depthMm: feetInchesToMm(10, 0),
      float: { source: "manual", capacityG: 1.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.16 },
      },
      mainline: { source: "manual", diameterMm: 0.18 },
    });
    const result = suggest(current, { olivetteStepsG: steps });
    expect(result.ok).toBe(true);
    const olivette = result.shot.find((item) => item.group === "olivette");
    const locking = result.shot.filter((item) => item.group === "locking");
    expect(locking).toHaveLength(2);
    expect(locking.every((item) => item.size === "No. 10")).toBe(true);
    expect(locking.some((item) => item.positionMm < (olivette?.positionMm ?? 0))).toBe(true);
    expect(locking.some((item) => item.positionMm > (olivette?.positionMm ?? 0))).toBe(true);
    expect(result.shotTotalG).toBeLessThanOrEqual(result.budgetG);
  });

  it("places the olivette as close to 12 in as a short depth allows", () => {
    const current = rig({
      pattern: "olivette",
      patternOptions: { droppersBelowOlivette: false },
      depthMm: inchesToMm(8),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.12 },
      },
      float: { source: "manual", capacityG: 0.5 },
    });
    const result = suggest(current, { olivetteStepsG: steps });
    expect(result.ok).toBe(true);
    expect(result.shot.find((item) => item.group === "olivette")?.positionMm).toBeCloseTo(inchesToMm(8), 5);
    expect(result.flags.some((flag) => flag.code === "placed-as-close-as-depth-allows")).toBe(true);
  });
});

describe("deep bulk rule", () => {
  it("keeps a deep bulk as No. 8 or smaller below 0.8 g", () => {
    const { result } = suggested({
      pattern: "bulk-only",
      patternOptions: {},
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 0.5 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    expect(result.ok).toBe(true);
    expect(result.shot.every((item) => item.group === "bulk")).toBe(true);
    expect(result.shot.every((item) => (item.weightG ?? 0) <= 0.06)).toBe(true);
  });

  it("places a deep bulk as an olivette from 0.8 g when the bulk would need a larger shot", () => {
    const current = rig({
      pattern: "bulk-plus-droppers",
      patternOptions: { dropperCount: 2, droppersBelowOlivette: false },
      depthMm: feetInchesToMm(8, 0),
      float: { source: "manual", capacityG: 1 },
      hooklength: {
        lengthMm: inchesToMm(6),
        line: { source: "manual", diameterMm: 0.14 },
      },
    });
    const placed = suggest(current);
    expect(placed.flags.some((flag) => flag.code === "bulk-placed-as-olivette")).toBe(true);
    expect(placed.ok).toBe(true);
    expect(placed.pattern).toBe("bulk-plus-droppers");
    expect(placed.shot.some((item) => item.group === "olivette")).toBe(true);
    expect(placed.shot.every((item) => item.size !== "No. 4" && item.size !== "No. 6")).toBe(true);

    const blocked = suggest(current, { olivetteStepsG: [] });
    expect(blocked.flags.some((flag) => flag.code === "bulk-placed-as-olivette")).toBe(true);
    expect(blocked.flags.some((flag) => flag.code === "olivette-steps-unavailable")).toBe(true);
  });
});

describe("suggestion procedure", () => {
  it("does not suggest shot without a pattern", () => {
    const current = rig();
    const { suggestedPattern: _suggested, ...rest } = current;
    const result = suggest({ ...rest, pattern: "edited" });
    expect(result.ok).toBe(false);
    expect(result.flags.some((flag) => flag.code === "no-pattern")).toBe(true);
  });

  it("applies a suggestion onto the rig", () => {
    const current = rig();
    const result = suggest(current);
    const next = applySuggestion(current, result);
    expect(next.shot.length).toBe(result.shot.length);
    expect(next.pattern).toBe("bulk-plus-droppers");
  });
});
