import { describe, expect, it } from "vitest";
import {
  MIN_DRAG_GAP_MM,
  SNAP_INCH_MM,
  applySuggestion,
  constrainShotPosition,
  createRig,
  moveShot,
  nudgeConstrained,
  removeShot,
  restoreSuggestedPlacement,
  snapPositionMm,
  snapStepMm,
  suggest,
} from "../src/engine/index.js";
import { inchesToMm } from "../src/engine/units.js";
import { draft } from "./helpers.js";

function cockedRig() {
  const rig = createRig(draft());
  const suggestion = suggest(rig);
  return applySuggestion(rig, suggestion);
}

describe("shot move, clamp, snap and remove", () => {
  it("snaps feet-and-inches moves to a quarter inch and metres moves to 5 mm", () => {
    expect(snapStepMm("ft-in")).toBeCloseTo(SNAP_INCH_MM, 6);
    expect(snapStepMm("m")).toBe(5);
    expect(snapPositionMm(100, 5)).toBe(100);
    expect(snapPositionMm(102, 5)).toBe(100);
    expect(snapPositionMm(104, 5)).toBe(105);
    expect(snapPositionMm(inchesToMm(4) + 2, SNAP_INCH_MM)).toBeCloseTo(inchesToMm(4), 5);
  });

  it("clamps a drag onto the line and stops it passing a neighbour", () => {
    const rig = cockedRig();
    const shot = [...rig.shot].sort((a, b) => a.positionMm - b.positionMm);
    const low = shot[0]!;
    const next = shot[1]!;
    const belowHook = constrainShotPosition(rig, low.id, -20, "m");
    expect(belowHook).toBeGreaterThan(0);
    expect(belowHook).toBeLessThanOrEqual(5);

    const aboveFloat = constrainShotPosition(rig, low.id, rig.depthMm + 40, "m");
    expect(aboveFloat).toBeLessThanOrEqual(rig.depthMm);

    const through = constrainShotPosition(rig, low.id, next.positionMm + 30, "m");
    expect(through).toBeLessThanOrEqual(next.positionMm - MIN_DRAG_GAP_MM + 1e-6);
    expect(through).toBeGreaterThan(low.positionMm - 40);
  });

  it("lets a keyboard nudge move by the snap step and stay on the line", () => {
    const rig = { ...cockedRig(), displayUnit: "m" as const };
    const shot = [...rig.shot].sort((a, b) => a.positionMm - b.positionMm)[0]!;
    const up = nudgeConstrained(rig, shot.id, 1, "m");
    const down = nudgeConstrained(rig, shot.id, -1, "m");
    expect(up).not.toBeNull();
    expect(down).not.toBeNull();
    expect(up!).toBeGreaterThanOrEqual(shot.positionMm);
    expect(down!).toBeLessThanOrEqual(shot.positionMm);
    expect(down!).toBeGreaterThan(0);
  });

  it("removes a shot, recomputes buoyancy, and can restore the suggested placement", () => {
    const rig = cockedRig();
    const bulk = rig.shot.find((item) => item.group === "bulk") ?? rig.shot[0]!;
    const removed = removeShot(rig, bulk.id);
    expect(removed.ok).toBe(true);
    expect(removed.rig.shot.some((item) => item.id === bulk.id)).toBe(false);
    expect(removed.rig.manualOverride).toBe(true);
    expect(removed.rig.pattern).toBe("edited");
    expect(removed.buoyancy.state).toBe("sitting-high");
    expect(removed.rig.suggestedShot?.map((item) => item.id)).toEqual(rig.shot.map((item) => item.id));

    const moved = moveShot(removed.rig, removed.rig.shot[0]!.id, removed.rig.shot[0]!.positionMm + 10);
    expect(moved.ok).toBe(true);
    const restored = restoreSuggestedPlacement(moved.rig);
    expect(restored.ok).toBe(true);
    expect(restored.rig.manualOverride).toBe(false);
    expect(restored.rig.shot.map((item) => [item.id, item.positionMm])).toEqual(
      rig.shot.map((item) => [item.id, item.positionMm]),
    );
    expect(restored.buoyancy.state).toBe("cocked");
  });
});
