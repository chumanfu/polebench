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
  tipFullyUnder,
  visibleTipFraction,
} from "../src/app/animation/motion.js";
import { cockMsFor, poseAt, sceneFor } from "../src/app/animation/pose.js";
import { maxChordDeviation, pathBetween, samplePath, sagBetween } from "../src/app/animation/curve.js";
import { hookProgress, planFall, settleShare, shotProgress, motionFor, sinkSpeed } from "../src/app/animation/fall.js";
import { fallContext } from "../src/app/animation/pose.js";
import { buildScene } from "../src/app/graphics/rig-geometry.js";
import { countOvershoots, createSpring, springSettled, stepSpring } from "../src/app/animation/spring.js";
import { idleBob, surfaceOffset } from "../src/app/animation/water.js";
import { rig } from "./helpers.js";

function settledPose(sample = rig()) {
  const scene = sceneFor(sample);
  const band = sample.depthMm > 1828.8 ? "deep" : sample.depthMm < 914.4 ? "shallow" : "deck";
  return {
    scene,
    pose: poseAt({
      rig: sample,
      scene,
      elapsedMs: introDurationMs(band, cockMsFor(sample)),
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    }),
  };
}

function cockPose(sample: ReturnType<typeof rig>, fallShare: number) {
  const scene = sceneFor(sample);
  const cockMs = cockMsFor(sample);
  return poseAt({
    rig: sample,
    scene,
    elapsedMs: 700 + cockMs * fallShare,
    reducedMotion: false,
    playing: true,
    waterPhase: 0,
    bite: null,
    heldUnder: false,
  });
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

  it("lets a bulk shot fall before a dropper on the same cock", () => {
    const plan = planFall(
      [
        { id: "bulk", size: "No. 8", weightG: 0.06, positionMm: 300, group: "bulk" },
        { id: "drop", size: "No. 10", weightG: 0.04, positionMm: 120, group: "dropper" },
      ],
      1370,
      "bulk-plus-droppers",
    );
    expect(shotProgress(0.4, motionFor(plan, "bulk"))).toBeGreaterThan(shotProgress(0.4, motionFor(plan, "drop")));
    expect(shotProgress(1, motionFor(plan, "drop"))).toBe(1);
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
    const strung = rig({
      pattern: "strung",
      shot: [
        { id: "s1", size: "No. 8", weightG: 0.06, positionMm: 220, group: "strung" },
        { id: "s2", size: "No. 8", weightG: 0.06, positionMm: 160, group: "strung" },
        { id: "s3", size: "No. 8", weightG: 0.06, positionMm: 100, group: "strung" },
      ],
    });
    const strungPose = poseAt({
      rig: strung,
      scene: sceneFor(strung),
      elapsedMs: 700 + 900,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    });
    expect(strungPose.lineCurve).toBe(true);
    expect(strungPose.linePath.includes("Q")).toBe(true);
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

describe("placement drives the fall", () => {
  const depth = 1371.6;
  const bulkLow = [
    { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 310, group: "bulk" as const },
    { id: "b2", size: "No. 6" as const, weightG: 0.1, positionMm: 302, group: "bulk" as const },
    { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 180, group: "dropper" as const },
    { id: "d2", size: "No. 11" as const, weightG: 0.03, positionMm: 110, group: "dropper" as const },
  ];
  const bulkHigh = bulkLow.map((shot) => ({ ...shot, positionMm: shot.positionMm + 280 }));
  const strung = [
    { id: "s1", size: "No. 8" as const, weightG: 0.06, positionMm: 102, group: "strung" as const },
    { id: "s2", size: "No. 8" as const, weightG: 0.06, positionMm: 153, group: "strung" as const },
    { id: "s3", size: "No. 8" as const, weightG: 0.06, positionMm: 204, group: "strung" as const },
    { id: "s4", size: "No. 8" as const, weightG: 0.06, positionMm: 255, group: "strung" as const },
  ];
  const lockingHigh = [
    { id: "lock", size: "No. 10" as const, weightG: 0.04, positionMm: 1100, group: "locking" as const },
    { id: "olive", weightG: 0.3, positionMm: 305, group: "olivette" as const, olivetteMarkingG: 0.3 },
  ];

  it("drops a low bulk sooner than the same bulk moved up the line", () => {
    const low = planFall(bulkLow, depth, "bulk-plus-droppers");
    const high = planFall(bulkHigh, depth, "bulk-plus-droppers");
    expect(motionFor(low, "b1").rate).toBeGreaterThan(motionFor(high, "b1").rate);
    expect(low.durationScale).toBeLessThan(high.durationScale);
  });

  it("makes strung shot fall slower and more evenly than a bulk and droppers", () => {
    const bulkPlan = planFall(bulkLow, depth, "bulk-plus-droppers");
    const strungPlan = planFall(strung, depth, "strung");
    expect(strungPlan.durationScale).toBeGreaterThan(bulkPlan.durationScale);
    expect(strungPlan.curve).toBeGreaterThan(bulkPlan.curve);
    const strungRates = strungPlan.shots.map((shot) => shot.rate);
    const spread = Math.max(...strungRates) - Math.min(...strungRates);
    expect(spread).toBeLessThan(0.08);
    expect(motionFor(bulkPlan, "b1").rate).toBeGreaterThan(motionFor(bulkPlan, "d2").rate);
  });

  it("keeps an olivette straighter than a dropper, and locking shot beside it fall with it", () => {
    const plan = planFall(
      [
        { id: "lock-low", size: "No. 10", weightG: 0.04, positionMm: 297, group: "locking" },
        { id: "olive", weightG: 0.3, positionMm: 305, group: "olivette", olivetteMarkingG: 0.3 },
        { id: "lock-high", size: "No. 10", weightG: 0.04, positionMm: 313, group: "locking" },
        { id: "drop", size: "No. 11", weightG: 0.03, positionMm: 140, group: "dropper" },
      ],
      depth,
      "locking-shot",
    );
    expect(motionFor(plan, "olive").straighten).toBeGreaterThan(motionFor(plan, "drop").straighten);
    expect(motionFor(plan, "lock-high").rate).toBeCloseTo(motionFor(plan, "olive").rate, 2);
    expect(motionFor(plan, "lock-high").straighten).toBeGreaterThan(0.9);
    expect(motionFor(plan, "lock-low").lag).toBeLessThan(0.08);
  });

  it("lets locking shot near the float fall slowly, with the hook lagging behind", () => {
    const plan = planFall(lockingHigh, depth, "locking-shot");
    expect(motionFor(plan, "lock").rate).toBeLessThan(motionFor(plan, "olive").rate);
    expect(motionFor(plan, "lock").lag).toBeGreaterThan(0.25);
    expect(plan.hookLag).toBeGreaterThan(0.4);
    expect(hookProgress(0.4, plan.hookLag)).toBeLessThan(shotProgress(0.4, motionFor(plan, "olive")));
  });

  it("changes the mid-cock line when the pattern changes on the same float and depth", () => {
    const shared = { depthMm: depth, float: { source: "manual" as const, capacityG: 0.4 } };
    const bulkRig = rig({ ...shared, pattern: "bulk-plus-droppers", shot: bulkLow });
    const strungRig = rig({ ...shared, pattern: "strung", shot: strung });
    const lockRig = rig({ ...shared, pattern: "locking-shot", shot: lockingHigh });
    const bulkPose = cockPose(bulkRig, 0.42);
    const strungPose = cockPose(strungRig, 0.42);
    const lockPose = cockPose(lockRig, 0.42);
    const bulkLead = bulkPose.shots.find((shot) => shot.id === "b1")!;
    const bulkDrop = bulkPose.shots.find((shot) => shot.id === "d2")!;
    expect(bulkLead.y).toBeGreaterThan(sceneFor(bulkRig).waterY);
    expect(bulkDrop.y).toBeGreaterThan(bulkLead.y - 12);
    expect(bulkPose.linePath).not.toBe(strungPose.linePath);
    expect(strungPose.linePath).not.toBe(lockPose.linePath);
    expect(lockPose.hook.y).toBeLessThan(bulkPose.hook.y);
  });

  it("moves a shot's settled depth when that shot is moved", () => {
    const low = rig({ depthMm: depth, shot: bulkLow });
    const moved = rig({
      depthMm: depth,
      shot: bulkLow.map((shot) => (shot.id === "d2" ? { ...shot, positionMm: shot.positionMm + 80 } : shot)),
    });
    const lowPose = settledPose(low).pose;
    const movedPose = settledPose(moved).pose;
    const before = lowPose.shots.find((shot) => shot.id === "d2")!;
    const after = movedPose.shots.find((shot) => shot.id === "d2")!;
    expect(after.y).toBeLessThan(before.y - 8);
  });

  it("starts the line at the stem tip and crosses the surface without a jump", () => {
    const sample = rig({ depthMm: depth, shot: bulkLow });
    const scene = sceneFor(sample);
    const laid = poseAt({
      rig: sample,
      scene,
      elapsedMs: 80,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    });
    expect(laid.linePath.startsWith(`M ${laid.stemTop.x.toFixed(2)} ${laid.stemTop.y.toFixed(2)}`)).toBe(true);
    expect(laid.linePath.includes(`${laid.stemTip.x.toFixed(2)} ${laid.stemTip.y.toFixed(2)}`)).toBe(true);
    expect(laid.stemTip.y).toBeCloseTo(scene.waterY, 1);
    const laidCoords = [...laid.linePath.matchAll(/[ML] (-?\d+\.\d+) (-?\d+\.\d+)/g)];
    expect(laidCoords.length).toBeGreaterThan(3);
    expect(Number(laidCoords[laidCoords.length - 1]![2])).toBeGreaterThan(scene.waterY);

    const pose = cockPose(sample, 0.45);
    expect(pose.linePath.startsWith(`M ${pose.stemTop.x.toFixed(2)} ${pose.stemTop.y.toFixed(2)}`)).toBe(true);
    expect(pose.stemTip.y).toBeGreaterThan(scene.waterY);
    const coords = [...pose.linePath.matchAll(/[ML] (-?\d+\.\d+) (-?\d+\.\d+)/g)].map((match) => ({
      x: Number(match[1]),
      y: Number(match[2]),
    }));
    const tipIndex = coords.findIndex((point) => Math.abs(point.x - pose.stemTip.x) < 0.05 && Math.abs(point.y - pose.stemTip.y) < 0.05);
    expect(tipIndex).toBeGreaterThan(0);
    for (let i = tipIndex + 1; i < coords.length; i += 1) {
      const prev = coords[i - 1]!;
      const next = coords[i]!;
      expect(next.y).toBeGreaterThanOrEqual(prev.y - 2.5);
    }
  });

  it("draws a smaller float with the still-drawing proportions, and a full trailing string", () => {
    const sample = rig({ depthMm: depth, shot: bulkLow });
    const still = buildScene(sample, 360);
    const scene = sceneFor(sample);
    expect(scene.float.bodyLength).toBeGreaterThanOrEqual(Math.min(still.float.bodyLength, 40) - 0.01);
    expect(scene.float.bodyWidth / scene.float.bodyLength).toBeCloseTo(still.float.bodyWidth / still.float.bodyLength, 5);
    expect(scene.float.bristleLength / scene.float.bodyLength).toBeCloseTo(still.float.bristleLength / still.float.bodyLength, 5);
    const laid = poseAt({
      rig: sample,
      scene,
      elapsedMs: 80,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
      bite: null,
      heldUnder: false,
    });
    const trail = laid.hook.x - laid.stemTip.x;
    expect(trail).toBeGreaterThan(70);
    expect(laid.hook.x).toBeLessThanOrEqual(scene.width - 8);
    const xs = laid.shots.map((shot) => shot.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(16);
    expect(laid.shots[0]!.x).toBeLessThan(laid.shots[laid.shots.length - 1]!.x);
    expect(laid.hook.x).toBeGreaterThan(laid.shots[laid.shots.length - 1]!.x);
  });
});

describe("weight and curve", () => {
  const depth = 1371.6;

  it("sinks a heavier shot sooner than a lighter shot at the same place", () => {
    const heavy = planFall(
      [{ id: "shot", size: "No. 4", weightG: 0.2, positionMm: 220, group: "bulk" }],
      depth,
      "bulk-only",
    );
    const light = planFall(
      [{ id: "shot", size: "No. 11", weightG: 0.03, positionMm: 220, group: "bulk" }],
      depth,
      "bulk-only",
    );
    expect(sinkSpeed(0.2, "bulk", 0.15)).toBeGreaterThan(sinkSpeed(0.03, "bulk", 0.15));
    expect(settleShare(motionFor(heavy, "shot"))).toBeLessThan(settleShare(motionFor(light, "shot")));
    expect(shotProgress(0.45, motionFor(heavy, "shot"))).toBeGreaterThan(shotProgress(0.45, motionFor(light, "shot")));
  });

  it("orders an olivette, a bulk, and strung small shot by how soon they are down", () => {
    const olivette = planFall(
      [{ id: "olive", weightG: 0.3, positionMm: 280, group: "olivette", olivetteMarkingG: 0.3 }],
      depth,
      "olivette",
    );
    const bulk = planFall(
      [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 286, group: "bulk" },
        { id: "b2", size: "No. 6", weightG: 0.1, positionMm: 274, group: "bulk" },
      ],
      depth,
      "bulk-only",
    );
    const strung = planFall(
      [
        { id: "s1", size: "No. 10", weightG: 0.04, positionMm: 240, group: "strung" },
        { id: "s2", size: "No. 10", weightG: 0.04, positionMm: 180, group: "strung" },
        { id: "s3", size: "No. 10", weightG: 0.04, positionMm: 120, group: "strung" },
      ],
      depth,
      "strung",
    );
    expect(settleShare(motionFor(olivette, "olive"))).toBeLessThan(settleShare(motionFor(strung, "s3")));
    expect(settleShare(motionFor(bulk, "b1"))).toBeLessThan(settleShare(motionFor(strung, "s2")));
    expect(olivette.durationScale).toBeLessThan(strung.durationScale);
    expect(bulk.durationScale).toBeLessThan(strung.durationScale);
  });

  it("takes longer to cock the same rig when the shot are lighter", () => {
    const heavy = rig({
      depthMm: depth,
      shot: [
        { id: "b1", size: "No. 4", weightG: 0.2, positionMm: 300, group: "bulk" },
        { id: "d1", size: "No. 8", weightG: 0.06, positionMm: 160, group: "dropper" },
      ],
    });
    const light = rig({
      depthMm: depth,
      shot: [
        { id: "b1", size: "No. 10", weightG: 0.04, positionMm: 300, group: "bulk" },
        { id: "d1", size: "No. 12", weightG: 0.02, positionMm: 160, group: "dropper" },
      ],
    });
    expect(cockMsFor(heavy)).toBeLessThan(cockMsFor(light));
    const heavyPlan = planFall(heavy.shot, heavy.depthMm, heavy.pattern, fallContext(heavy));
    const lightPlan = planFall(light.shot, light.depthMm, light.pattern, fallContext(light));
    expect(heavyPlan.durationScale).toBeLessThan(lightPlan.durationScale);
  });

  it("takes longer on a deeper string and a longer hooklength", () => {
    const shot = [
      { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 280, group: "bulk" as const },
      { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 140, group: "dropper" as const },
    ];
    const shallow = rig({ depthMm: 700, shot });
    const deep = rig({ depthMm: 2100, shot });
    const longHook = rig({
      depthMm: 1371.6,
      shot,
      hooklength: { lengthMm: 254, line: { source: "manual", diameterMm: 0.14 } },
    });
    const shortHook = rig({ depthMm: 1371.6, shot });
    expect(cockMsFor(deep)).toBeGreaterThan(cockMsFor(shallow));
    expect(cockMsFor(longHook)).toBeGreaterThan(cockMsFor(shortHook));
  });

  it("draws a curve between shot while the line is falling", () => {
    const sample = rig({
      depthMm: depth,
      shot: [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 300, group: "bulk" },
        { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 180, group: "dropper" },
        { id: "d2", size: "No. 11", weightG: 0.03, positionMm: 100, group: "dropper" },
      ],
    });
    const pose = cockPose(sample, 0.4);
    const samples = samplePath(pose.linePath);
    for (let i = 0; i < pose.shots.length - 1; i += 1) {
      const a = pose.shots[i]!;
      const b = pose.shots[i + 1]!;
      const between = pathBetween(samples, a, b);
      expect(between.length).toBeGreaterThan(2);
      expect(maxChordDeviation(between, a, b)).toBeGreaterThan(1.4);
    }
  });

  it("keeps a gentle sag once the line has settled, rather than a ruled straight edge", () => {
    const { pose } = settledPose(
      rig({
        shot: [
          { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 280, group: "bulk" },
          { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 150, group: "dropper" },
        ],
      }),
    );
    const samples = samplePath(pose.linePath);
    const a = pose.shots[0]!;
    const b = pose.shots[1]!;
    const sag = maxChordDeviation(pathBetween(samples, a, b), a, b);
    expect(sag).toBeGreaterThan(0.6);
    expect(sag).toBeLessThan(5);
  });

  it("bows a slack span away from the straight chord", () => {
    const a = { x: 40, y: 80 };
    const b = { x: 48, y: 160 };
    const belly = sagBetween(a, b, 8, 5);
    expect(belly.length).toBe(4);
    expect(maxChordDeviation(belly, a, b)).toBeGreaterThan(6);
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
