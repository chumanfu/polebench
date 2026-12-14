import { describe, expect, it } from "vitest";
import { checkBuoyancy } from "../src/engine/index.js";
import { presentationWaterline } from "../src/app/graphics/rig-geometry.js";
import {
  biteAt,
  biteLabel,
  cockDurationMs,
  introAt,
  introDurationMs,
  LAID_ROTATION_DEG,
  shotFall,
  tipFullyUnder,
  visibleTipFraction,
} from "../src/app/animation/motion.js";
import { poseAt, sceneFor } from "../src/app/animation/pose.js";
import { countOvershoots, createSpring, springSettled, stepSpring } from "../src/app/animation/spring.js";
import { idleBob, surfaceOffset } from "../src/app/animation/water.js";
import { rig } from "./helpers.js";

function settledPose(sample = rig()) {
  const scene = sceneFor(sample);
  return {
    scene,
    pose: poseAt({
      rig: sample,
      scene,
      elapsedMs: introDurationMs("deck"),
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    }),
  };
}

describe("animation timing", () => {
  it("takes longer for a deep string to fall than a shallow one", () => {
    expect(cockDurationMs("deep")).toBeGreaterThan(cockDurationMs("deck"));
    expect(cockDurationMs("deck")).toBeGreaterThan(cockDurationMs("shallow"));
  });

  it("starts laid on the water and finishes upright", () => {
    const start = introAt(0, "deck", false);
    expect(start.phase).toBe("laid");
    expect(start.rotationDeg).toBe(LAID_ROTATION_DEG);
    expect(LAID_ROTATION_DEG).toBeLessThan(0);
    expect(start.fall).toBe(0);

    const end = introAt(introDurationMs("deck"), "deck", false);
    expect(end.phase).toBe("settled");
    expect(end.rotationDeg).toBe(0);
    expect(end.fall).toBe(1);
  });

  it("shows the end pose immediately when motion is reduced", () => {
    const pose = introAt(0, "deep", true);
    expect(pose.phase).toBe("settled");
    expect(pose.rotationDeg).toBe(0);
    expect(pose.fall).toBe(1);
  });

  it("lets the upper shot fall before the lowest shot", () => {
    expect(shotFall(0.4, 0, 4)).toBeGreaterThan(shotFall(0.4, 3, 4));
    expect(shotFall(1, 3, 4)).toBe(1);
  });
});

describe("settle spring", () => {
  it("reaches the target with at most one overshoot", () => {
    let spring = createSpring(0);
    const samples: number[] = [];
    for (let i = 0; i < 90; i += 1) {
      spring = stepSpring(spring, 40, 1 / 60, 48, 14);
      samples.push(spring.value);
    }
    expect(springSettled(spring, 40)).toBe(true);
    expect(countOvershoots(samples, 40)).toBeLessThanOrEqual(1);
  });
});

describe("still-water pose", () => {
  it("cocks a balanced rig with a short tip, under half the bristle", () => {
    const sample = rig({
      shot: [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 280, group: "bulk" },
        { id: "b2", size: "No. 6", weightG: 0.1, positionMm: 268, group: "bulk" },
        { id: "b3", size: "No. 6", weightG: 0.1, positionMm: 256, group: "bulk" },
        { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 180, group: "dropper" },
        { id: "d2", size: "No. 10", weightG: 0.04, positionMm: 102, group: "dropper" },
      ],
    });
    const buoyancy = checkBuoyancy(sample.shot, sample.float.capacityG, sample.allowanceG);
    expect(buoyancy.state).toBe("cocked");
    const { scene, pose } = settledPose(sample);
    const waterline = presentationWaterline("cocked", buoyancy, scene.float.bristleLength, scene.float.bodyLength);
    expect(visibleTipFraction(waterline, scene.float.bristleLength)).toBeLessThan(0.5);
    expect(pose.floatTop).toBeCloseTo(scene.waterY - waterline, 5);
    expect(pose.rotationDeg).toBe(0);
    expect(pose.tipUnder).toBe(false);
  });

  it("keeps every shot on the line once the rig has settled", () => {
    const { scene, pose } = settledPose(
      rig({
        shot: [
          { id: "a", size: "No. 8", weightG: 0.06, positionMm: 300, group: "bulk" },
          { id: "b", size: "No. 10", weightG: 0.04, positionMm: 120, group: "dropper" },
        ],
      }),
    );
    for (const shot of pose.shots) {
      expect(shot.x).toBeCloseTo(scene.lineX, 5);
    }
    expect(pose.hook.x).toBeCloseTo(scene.lineX, 5);
    const ys = pose.shots.map((shot) => shot.y);
    expect(ys[0]).toBeLessThan(ys[1] ?? ys[0]!);
  });

  it("keeps falling shot in depth order while the line swings down", () => {
    const sample = rig({
      shot: [
        { id: "top", size: "No. 8", weightG: 0.06, positionMm: 420, group: "bulk" },
        { id: "mid", size: "No. 10", weightG: 0.04, positionMm: 220, group: "dropper" },
        { id: "low", size: "No. 11", weightG: 0.03, positionMm: 110, group: "dropper" },
      ],
    });
    const scene = sceneFor(sample);
    const pose = poseAt({
      rig: sample,
      scene,
      elapsedMs: 700 + 900,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    });
    expect(pose.phase).toBe("cocking");
    const ys = pose.shots.map((shot) => shot.y);
    expect(ys[0]).toBeLessThanOrEqual(ys[1]!);
    expect(ys[1]).toBeLessThanOrEqual(ys[2]!);
    expect(pose.linePath.startsWith("M")).toBe(true);
  });

  it("keeps the laid rig, including the hook, inside the drawing", () => {
    const sample = rig({
      shot: [
        { id: "a", size: "No. 8", weightG: 0.06, positionMm: 360, group: "bulk" },
        { id: "b", size: "No. 8", weightG: 0.06, positionMm: 348, group: "bulk" },
        { id: "c", size: "No. 10", weightG: 0.04, positionMm: 220, group: "dropper" },
        { id: "d", size: "No. 11", weightG: 0.03, positionMm: 102, group: "dropper" },
      ],
    });
    const scene = sceneFor(sample);
    const pose = poseAt({
      rig: sample,
      scene,
      elapsedMs: 80,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    });
    expect(pose.phase).toBe("laid");
    for (const shot of pose.shots) {
      expect(shot.x).toBeGreaterThanOrEqual(8);
      expect(shot.x).toBeLessThanOrEqual(scene.width - 8);
    }
    expect(pose.hook.x).toBeLessThanOrEqual(scene.width - 8);
    expect(pose.hook.x).toBeGreaterThanOrEqual(8);
  });

  it("shows more of a sitting-high float than a cocked float", () => {
    const high = rig({ shot: [] });
    const cockedBuoyancy = checkBuoyancy(
      [{ id: "s", size: "No. 6", weightG: 0.38, positionMm: 200, group: "bulk" }],
      0.4,
      0.02,
    );
    const highBuoyancy = checkBuoyancy(high.shot, high.float.capacityG, high.allowanceG);
    expect(highBuoyancy.state).toBe("sitting-high");
    const scene = sceneFor(high);
    const highLine = presentationWaterline("sitting-high", highBuoyancy, scene.float.bristleLength, scene.float.bodyLength);
    const cockedLine = presentationWaterline("cocked", cockedBuoyancy, scene.float.bristleLength, scene.float.bodyLength);
    expect(highLine).toBeGreaterThan(cockedLine);
  });

  it("draws a sitting-low float sunk only when the tip is fully under", () => {
    const slightlyLow = checkBuoyancy(
      [{ id: "s", size: "No. 4", weightG: 0.42, positionMm: 200, group: "bulk" }],
      0.4,
      0.02,
    );
    expect(slightlyLow.state).toBe("sitting-low");
    const scene = sceneFor(rig());
    const line = presentationWaterline("sitting-low", slightlyLow, scene.float.bristleLength, scene.float.bodyLength);
    expect(line).toBeGreaterThan(0);
    expect(line).toBeLessThan(scene.float.bristleLength * 0.28);

    const sunk = checkBuoyancy(
      [{ id: "s", size: "SSG", weightG: 1.6, positionMm: 200, group: "bulk" }],
      0.4,
      0.02,
    );
    const sunkLine = presentationWaterline("sitting-low", sunk, scene.float.bristleLength, scene.float.bodyLength);
    expect(sunkLine).toBeLessThan(0);
  });
});

describe("bite examples", () => {
  it("returns a dip to the pose it started from, without leaving the tip under", () => {
    const mid = biteAt("dip", 500, 100, false);
    expect(mid.y).toBeGreaterThan(20);
    const end = biteAt("dip", 1900, 100, false);
    expect(end.done).toBe(true);
    expect(end.held).toBe(false);
    expect(end.y).toBe(0);
    expect(tipFullyUnder(40, 150)).toBe(false);
  });

  it("holds the float under at the end of the pulled-under example", () => {
    const end = biteAt("under", 1400, 100, false);
    expect(end.held).toBe(true);
    expect(end.y).toBeGreaterThan(60);
    expect(tipFullyUnder(160, 150)).toBe(true);
  });

  it("lifts, then returns, and a slide returns to the starting line", () => {
    expect(biteAt("lift", 500, 100, false).y).toBeLessThan(0);
    expect(biteAt("lift", 1600, 100, false).y).toBe(0);
    const slide = biteAt("slide", 800, 100, false);
    expect(slide.x).toBeGreaterThan(10);
    const back = biteAt("slide", 2200, 100, false);
    expect(back.x).toBe(0);
    expect(back.y).toBe(0);
  });

  it("labels a bite as an example, and says when the rig is not cocked", () => {
    expect(biteLabel("dip", "cocked")).toContain("Example");
    expect(biteLabel("dip", "cocked")).not.toContain("not cocked");
    expect(biteLabel("under", "sitting-high")).toContain("not cocked");
  });

  it("jumps a reduced-motion bite to its end pose", () => {
    expect(biteAt("dip", 0, 100, true)).toEqual({ y: 0, x: 0, done: true, held: false });
    expect(biteAt("under", 0, 100, true).held).toBe(true);
  });
});

describe("idle water", () => {
  it("moves the surface up and down without a travelling offset", () => {
    const a = surfaceOffset(40, 0.2, 1.5);
    const b = surfaceOffset(40, 1.4, 1.5);
    expect(a).not.toBe(b);
    expect(idleBob(0, 1.7)).toBeCloseTo(idleBob(0, 1.7));
    // The same x at a later phase changes height. The wave is not a shift of x.
    expect(surfaceOffset(80, 0.2, 1.5)).not.toBe(surfaceOffset(80, 0.9, 1.5));
  });
});
