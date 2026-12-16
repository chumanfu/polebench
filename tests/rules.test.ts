import { describe, expect, it } from "vitest";
import {
  addShot,
  changeCapacity,
  changeDepth,
  changeMainlineDiameter,
  depthBand,
  feetInchesToMm,
  moveShot,
  resolveCapacity,
  sizeStepsForDifference,
  suggest,
  validateRig,
} from "../src/engine/index.js";
import { inchesToMm } from "../src/engine/units.js";
import { rig } from "./helpers.js";

describe("units and depth bands", () => {
  it("stores feet and inches as millimetres", () => {
    expect(feetInchesToMm(2, 0)).toBeCloseTo(609.6, 6);
    expect(feetInchesToMm(1, 6)).toBeCloseTo(457.2, 6);
    expect(inchesToMm(4)).toBeCloseTo(101.6, 6);
  });

  it("uses the decided band edges", () => {
    expect(depthBand(feetInchesToMm(2, 11))).toBe("shallow");
    expect(depthBand(feetInchesToMm(3, 0))).toBe("deck");
    expect(depthBand(feetInchesToMm(6, 0))).toBe("deck");
    expect(depthBand(feetInchesToMm(6, 0) + 0.1)).toBe("deep");
  });
});

describe("4x-style ratings", () => {
  it("converts each decided rating to its single gram figure", () => {
    expect(resolveCapacity({ rating: "4x16" })).toMatchObject({ status: "grams", capacityG: 0.5 });
    expect(resolveCapacity({ rating: "4×20" })).toMatchObject({ status: "grams", capacityG: 1 });
    expect(resolveCapacity({ rating: "3x10" })).toMatchObject({ capacityG: 0.1 });
    expect(resolveCapacity({ rating: "6x20" })).toMatchObject({ capacityG: 1.5 });
  });

  it("asks for grams when the rating is not in the table", () => {
    const result = resolveCapacity({ rating: "4x22" });
    expect(result.status).toBe("needs-grams");
  });

  it("keeps a gram marking instead of converting the rating", () => {
    const result = resolveCapacity({ rating: "4x16", capacityG: 0.4 });
    expect(result).toMatchObject({ status: "grams", capacityG: 0.4, source: "grams" });
  });
});

describe("validation limits", () => {
  it("rejects a rig outside the decided limits and names the field", () => {
    const current = rig({ float: { source: "manual", capacityG: 0 } });
    const result = validateRig(current);
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.field === "float.capacityG")).toBe(true);
  });

  it("rejects a manual capacity above 10 g", () => {
    const result = validateRig(rig({ float: { source: "manual", capacityG: 10.1 } }));
    expect(result.errors.some((error) => error.field === "float.capacityG")).toBe(true);
  });

  it("rejects depth outside 152 mm to 6096 mm", () => {
    expect(validateRig(rig({ depthMm: 100 })).errors.some((error) => error.field === "depthMm")).toBe(true);
    expect(validateRig(rig({ depthMm: 7000, hooklength: { lengthMm: 100, line: { source: "manual", diameterMm: 0.12 } } })).ok).toBe(false);
  });

  it("allows fishing length deeper than the swim depth (over depth)", () => {
    const result = validateRig(
      rig({
        depthMm: feetInchesToMm(6, 0),
        swimDepthMm: feetInchesToMm(4, 0),
        hooklength: { lengthMm: inchesToMm(4), line: { source: "manual", diameterMm: 0.14 } },
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.errors.some((error) => error.field === "depthMm")).toBe(false);
    expect(result.errors.some((error) => /swim/i.test(error.message))).toBe(false);
  });

  it("warns when the hooklength is not finer than the mainline and still allows the rig", () => {
    const result = validateRig(
      rig({
        hooklength: { lengthMm: inchesToMm(4), line: { source: "manual", diameterMm: 0.16 } },
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.warnings.some((warning) => warning.field === "hooklength.line.diameterMm")).toBe(true);
  });

  it("refuses a shot position outside the line", () => {
    const current = rig({
      shot: [{ id: "shot-1", size: "No. 10", weightG: 0.04, positionMm: 120, group: "dropper" }],
    });
    const result = addShot(current, "No. 12", current.depthMm + 1);
    expect(result.ok).toBe(false);
    expect(result.errors[0]?.field).toBe("positionMm");
  });
});

describe("budget, allowance and adjustments", () => {
  it("changing capacity changes the budget and leaves the current shot", () => {
    const current = rig({
      shot: [{ id: "shot-1", size: "No. 8", weightG: 0.06, positionMm: 120, group: "bulk" }],
    });
    const before = suggest(current);
    const changed = changeCapacity(current, 0.6);
    const after = suggest(changed.rig);
    expect(changed.rig.shot).toHaveLength(1);
    expect(after.budgetG).not.toBe(before.budgetG);
    expect(after.budgetG).toBeCloseTo(0.58, 6);
  });

  it("changing line diameter does not change the allowance", () => {
    const current = rig();
    const changed = changeMainlineDiameter(current, 0.18);
    expect(changed.rig.allowanceG).toBe(current.allowanceG);
    expect(changed.rig.allowanceG).toBe(0.02);
    const before = suggest(current);
    const after = suggest(changed.rig);
    expect(after.allowanceG).toBe(before.allowanceG);
    expect(after.buoyancy?.state).toBe(before.buoyancy?.state);
  });

  it("refuses a depth change that would put a shot above the float", () => {
    const current = rig({
      depthMm: feetInchesToMm(4, 0),
      shot: [{ id: "shot-1", size: "No. 8", weightG: 0.06, positionMm: feetInchesToMm(3, 6), group: "bulk" }],
    });
    const result = changeDepth(current, feetInchesToMm(3, 0));
    expect(result.ok).toBe(false);
    expect(result.errors[0]?.message).toContain("shot-1");
  });

  it("moving a shot does not change the presentation state", () => {
    const current = rig({
      float: { source: "manual", capacityG: 0.4 },
      shot: [
        { id: "shot-1", size: "No. 10", weightG: 0.04, positionMm: 102, group: "dropper" },
        { id: "shot-2", size: "No. 10", weightG: 0.04, positionMm: 229, group: "dropper" },
        { id: "shot-3", size: "No. 6", weightG: 0.1, positionMm: 305, group: "bulk" },
        { id: "shot-4", size: "No. 6", weightG: 0.1, positionMm: 313, group: "bulk" },
        { id: "shot-5", size: "No. 6", weightG: 0.1, positionMm: 321, group: "bulk" },
      ],
    });
    const before = suggest({ ...current, shot: [] });
    const moved = moveShot(current, "shot-1", 110);
    expect(moved.ok).toBe(true);
    expect(moved.buoyancy.state).toBe("cocked");
    expect(moved.rig.shot.find((item) => item.id === "shot-1")?.positionMm).toBe(110);
    expect(before.budgetG).toBeCloseTo(0.38, 6);
  });

  it("keeps a suggestion at or under the budget and reports the remainder", () => {
    const result = suggest(
      rig({
        float: { source: "manual", capacityG: 0.1 },
        depthMm: feetInchesToMm(1, 6),
        patternOptions: { dropperCount: 2 },
        hooklength: { lengthMm: inchesToMm(4), line: { source: "manual", diameterMm: 0.1 } },
        mainline: { source: "manual", diameterMm: 0.12 },
        hook: { source: "manual", size: 20, barb: "barbless" },
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.shotTotalG).toBeLessThanOrEqual(result.budgetG);
    expect(result.remainderG).toBeCloseTo(result.budgetG - result.shotTotalG, 6);
  });
});

describe("chart-step scoring", () => {
  it("treats a zero difference as within one size step", () => {
    expect(sizeStepsForDifference(0)).toBe(0);
  });

  it("counts chart steps by each step's own weight", () => {
    expect(sizeStepsForDifference(0.01)).toBe(1);
    expect(sizeStepsForDifference(0.02)).toBe(2);
    expect(sizeStepsForDifference(0.021)).toBe(3);
  });
});
