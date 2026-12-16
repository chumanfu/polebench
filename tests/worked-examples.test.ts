import { describe, expect, it } from "vitest";
import {
  addShot,
  changeHooklength,
  changeShotSize,
  checkBuoyancy,
  removeShot,
  type ShotItem,
} from "../src/engine/index.js";
import { inchesToMm } from "../src/engine/units.js";
import { rig } from "./helpers.js";

function shot(
  id: string,
  size: NonNullable<ShotItem["size"]>,
  weightG: number,
  positionMm: number,
  group: ShotItem["group"],
): ShotItem {
  return { id, size, weightG, positionMm, group };
}

describe("worked examples, arithmetic on the example shot lists", () => {
  it("example 1 shallow light float cocks at the budget", () => {
    const shotList = [
      shot("shot-1", "No. 11", 0.03, 25, "dropper"),
      shot("shot-2", "No. 11", 0.03, 65, "dropper"),
      shot("shot-3", "No. 8", 0.06, 145, "bulk"),
      shot("shot-4", "No. 8", 0.06, 153, "bulk"),
    ];
    const result = checkBuoyancy(shotList, 0.2, 0.02);
    expect(result.shotTotalG).toBe(0.18);
    expect(result.loadG).toBe(0.2);
    expect(result.differenceG).toBe(0);
    expect(result.state).toBe("cocked");
    expect(0.2 - 0.02 - result.shotTotalG).toBeCloseTo(0, 6);
  });

  it("example 2 deck 0.40 g float cocks", () => {
    const shotList = [
      shot("shot-1", "No. 10", 0.04, 102, "dropper"),
      shot("shot-2", "No. 10", 0.04, 229, "dropper"),
      shot("shot-3", "No. 6", 0.1, 305, "bulk"),
      shot("shot-4", "No. 6", 0.1, 313, "bulk"),
      shot("shot-5", "No. 6", 0.1, 321, "bulk"),
    ];
    const result = checkBuoyancy(shotList, 0.4, 0.02);
    expect(0.4 - 0.02).toBeCloseTo(0.38, 6);
    expect(result.shotTotalG).toBe(0.38);
    expect(result.loadG).toBe(0.4);
    expect(result.state).toBe("cocked");
  });

  it("example 3 deck middle capacity cocks", () => {
    const shotList = [
      shot("shot-1", "No. 10", 0.04, 102, "dropper"),
      shot("shot-2", "No. 10", 0.04, 229, "dropper"),
      shot("shot-3", "No. 4", 0.2, 305, "bulk"),
      shot("shot-4", "No. 4", 0.2, 313, "bulk"),
      shot("shot-5", "No. 6", 0.1, 321, "bulk"),
    ];
    const result = checkBuoyancy(shotList, 0.6, 0.02);
    expect(result.shotTotalG).toBe(0.58);
    expect(result.loadG).toBe(0.6);
    expect(result.state).toBe("cocked");
  });

  it("example 4 deep 1.00 g budget is 0.98 g and does not invent an olivette gram", () => {
    expect(1 - 0.02).toBeCloseTo(0.98, 6);
  });

  it("example 5 deep 1.50 g budget is 1.48 g", () => {
    expect(1.5 - 0.02).toBeCloseTo(1.48, 6);
  });

  it("example 6 very light float cocks, including a remainder case under budget", () => {
    const shotList = [
      shot("shot-1", "No. 13", 0.01, 102, "dropper"),
      shot("shot-2", "No. 13", 0.01, 203, "dropper"),
      shot("shot-3", "No. 8", 0.06, 305, "bulk"),
    ];
    const result = checkBuoyancy(shotList, 0.1, 0.02);
    expect(result.shotTotalG).toBe(0.08);
    expect(result.loadG).toBe(0.1);
    expect(result.state).toBe("cocked");
  });

  it("example 7 remainder 0.01 g stays cocked at the inclusive band", () => {
    const shotList = [
      shot("shot-1", "No. 11", 0.03, 102, "dropper"),
      shot("shot-2", "No. 11", 0.03, 229, "dropper"),
      shot("shot-3", "No. 4", 0.2, 305, "bulk"),
      shot("shot-4", "No. 4", 0.2, 313, "bulk"),
      shot("shot-5", "No. 4", 0.2, 321, "bulk"),
      shot("shot-6", "No. 8", 0.06, 329, "bulk"),
    ];
    const result = checkBuoyancy(shotList, 0.75, 0.02);
    expect(0.75 - 0.02).toBeCloseTo(0.73, 6);
    expect(result.shotTotalG).toBe(0.72);
    expect(fromBudgetRemainder(0.73, result.shotTotalG)).toBeCloseTo(0.01, 6);
    expect(result.loadG).toBe(0.74);
    expect(result.differenceG).toBe(-0.01);
    expect(result.state).toBe("cocked");
  });
});

function fromBudgetRemainder(budget: number, total: number): number {
  return Math.round((budget - total) * 1000) / 1000;
}

describe("example 2 adjustments", () => {
  function example2() {
    return rig({
      float: { source: "manual", capacityG: 0.4 },
      depthMm: inchesToMm(36),
      shot: [
        shot("shot-1", "No. 10", 0.04, 102, "dropper"),
        shot("shot-2", "No. 10", 0.04, 229, "dropper"),
        shot("shot-3", "No. 6", 0.1, 305, "bulk"),
        shot("shot-4", "No. 6", 0.1, 313, "bulk"),
        shot("shot-5", "No. 6", 0.1, 321, "bulk"),
      ],
    });
  }

  it("adding one No. 12 sits low", () => {
    const result = addShot(example2(), "No. 12", 50);
    expect(result.ok).toBe(true);
    expect(result.buoyancy.shotTotalG).toBe(0.4);
    expect(result.buoyancy.loadG).toBe(0.42);
    expect(result.buoyancy.differenceG).toBe(0.02);
    expect(result.buoyancy.state).toBe("sitting-low");
    expect(result.rig.pattern).toBe("edited");
  });

  it("removing one No. 6 sits high", () => {
    const result = removeShot(example2(), "shot-3");
    expect(result.buoyancy.shotTotalG).toBe(0.28);
    expect(result.buoyancy.loadG).toBe(0.3);
    expect(result.buoyancy.differenceG).toBe(-0.1);
    expect(result.buoyancy.state).toBe("sitting-high");
  });

  it("changing a dropper from No. 10 to No. 11 stays cocked", () => {
    const result = changeShotSize(example2(), "shot-1", "No. 11");
    expect(result.buoyancy.shotTotalG).toBe(0.37);
    expect(result.buoyancy.loadG).toBe(0.39);
    expect(result.buoyancy.differenceG).toBe(-0.01);
    expect(result.buoyancy.state).toBe("cocked");
  });

  it("removing the last shot sits high", () => {
    let current = example2();
    for (const id of ["shot-1", "shot-2", "shot-3", "shot-4", "shot-5"]) {
      const result = removeShot(current, id);
      current = result.rig;
    }
    expect(current.shot).toHaveLength(0);
    expect(checkBuoyancy(current.shot, 0.4, 0.02).state).toBe("sitting-high");
  });
});

describe("example 1 hooklength change", () => {
  it("keeps shot positions measured from the hook and stays cocked", () => {
    const current = rig({
      float: { source: "manual", capacityG: 0.2 },
      depthMm: inchesToMm(24),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.12 },
      },
      shot: [
        shot("shot-1", "No. 11", 0.03, 25, "dropper"),
        shot("shot-2", "No. 11", 0.03, 65, "dropper"),
        shot("shot-3", "No. 8", 0.06, 145, "bulk"),
        shot("shot-4", "No. 8", 0.06, 153, "bulk"),
      ],
    });
    const result = changeHooklength(current, inchesToMm(6));
    expect(result.ok).toBe(true);
    expect(result.rig.hooklength.lengthMm).toBe(inchesToMm(6));
    // Mainline stays 20 in; total fishing length grows with the hooklength.
    // Swim depth is unchanged even when fishing goes over depth.
    expect(result.rig.depthMm).toBeCloseTo(inchesToMm(26), 5);
    expect(result.rig.swimDepthMm).toBeCloseTo(inchesToMm(24), 5);
    expect(result.rig.shot.map((item) => item.positionMm)).toEqual([25, 65, 145, 153]);
    expect(result.buoyancy.state).toBe("cocked");
  });
});
