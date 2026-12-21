import { describe, expect, it } from "vitest";
import { checkBuoyancy } from "../src/engine/index.js";
import {
  ANIMATION_MIN_HOOK_PX,
  DRAWING_TOLERANCE,
  MIN_HOOK_PX,
  hookDrawScale,
  presentationWaterline,
} from "../src/app/graphics/rig-geometry.js";
import { hookOverallMm } from "../src/app/graphics/real-size.js";
import { hookExtent, hookShape } from "../src/app/graphics/hook-profile.js";
import {
  cockDurationMs,
  introAt,
  introDurationMs,
  LAID_ROTATION_DEG,
  tipFullyUnder,
  visibleTipFraction,
} from "../src/app/animation/motion.js";
import {
  bulkReach,
  cockDelayScale,
  cockPoseAt,
  cockSpringOffset,
  cockTiming,
  dipPx,
  leadShot,
  lineTaut,
  pendulumPoint,
  reboundMs,
  slackTiltDeg,
  COCK_DAMPING,
  COCK_STIFFNESS,
  SLACK_TILT_MAX,
  SLACK_TILT_MIN,
} from "../src/app/animation/cock.js";
import { cockMsFor, cockTimingFor, introDurationFor, poseAt, sceneFor, segmentPlanFor } from "../src/app/animation/pose.js";
import {
  angularDampingK,
  hookSwingProgress,
  lineDragArea,
  planSegments,
  segmentProgress,
  shotDragArea,
  shotSwingProgress,
  terminalVelocity,
  HOOK_MASS_G,
} from "../src/app/animation/segments.js";
import { maxChordDeviation, pathBetween, samplePath, sagBetween } from "../src/app/animation/curve.js";
import {
  relativeBow,
  turnsBounded,
  unfurlBowPx,
  unfurlHooklength,
  yMonotonicDown,
} from "../src/app/animation/hooklength.js";
import { hookProgress, planFall, settleShare, shotProgress, motionFor, sinkSpeed } from "../src/app/animation/fall.js";
import { fallContext } from "../src/app/animation/pose.js";
import { buildScene, linePoint } from "../src/app/graphics/rig-geometry.js";
import { feetInchesToMm, inchesToMm } from "../src/engine/units.js";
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
      elapsedMs: introDurationFor(sample),
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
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

describe("resting pose", () => {
  it("ends upright with the line settled and the tip still showing", () => {
    const sample = rig({
      shot: [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 280, group: "bulk" },
        { id: "b2", size: "No. 6", weightG: 0.1, positionMm: 268, group: "bulk" },
        { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 160, group: "dropper" },
      ],
    });
    const { scene, pose } = settledPose(sample);
    expect(pose.phase).toBe("settled");
    expect(pose.rotationDeg).toBe(0);
    expect(pose.floatX).toBeCloseTo(scene.lineX, 5);
    expect(tipFullyUnder(pose.floatTop, scene.waterY)).toBe(false);
    for (const shot of pose.shots) expect(shot.x).toBeCloseTo(scene.lineX, 5);
    expect(pose.hook.x).toBeCloseTo(scene.lineX, 5);
    expect(pose.hook.y).toBeGreaterThan(pose.shots[pose.shots.length - 1]!.y);
  });

  it("lays the extra line on the bed once an over-depth rig has settled", () => {
    const sample = rig({
      depthMm: feetInchesToMm(6, 0),
      swimDepthMm: feetInchesToMm(4, 0),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.14 },
      },
      shot: [{ id: "d1", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(8), group: "dropper" }],
    });
    const { scene, pose } = settledPose(sample);
    expect(scene.overDepthMm).toBeGreaterThan(10);
    expect(pose.hook.x).toBeGreaterThan(scene.lineX + 8);
    expect(pose.hook.y).toBeCloseTo(scene.bedY, 5);
    expect(scene.hookY).toBeCloseTo(scene.bedY, 5);
    expect(scene.hookX - scene.lineX).toBeGreaterThanOrEqual(46 - 0.5);
    const drawn = scene.hookScale * hookExtent(hookShape(sample.hook), sample.hook.size);
    expect(drawn).toBeGreaterThanOrEqual(MIN_HOOK_PX - 0.2);
    const contact = `${scene.lineX.toFixed(2)} ${scene.bedY.toFixed(2)}`;
    expect(pose.linePath).toContain(contact);
    const laid = linePoint(scene, sample.depthMm, inchesToMm(2));
    expect(laid.y).toBeCloseTo(scene.bedY, 5);
    expect(laid.x).toBeGreaterThan(scene.lineX);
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
    });
    expect(laid.linePath.startsWith(`M ${laid.stemTop.x.toFixed(2)} ${laid.stemTop.y.toFixed(2)}`)).toBe(true);
    expect(laid.linePath.includes(`${laid.stemTip.x.toFixed(2)} ${laid.stemTip.y.toFixed(2)}`)).toBe(true);
    expect(laid.stemTip.y).toBeCloseTo(scene.waterY, 1);
    const pathPoints = (d: string) =>
      [...d.matchAll(/(?:[ML]|Q -?\d+\.\d+ -?\d+\.\d+) (-?\d+\.\d+) (-?\d+\.\d+)/g)].map((match) => ({
        x: Number(match[1]),
        y: Number(match[2]),
      }));
    const laidCoords = pathPoints(laid.linePath);
    expect(laidCoords.length).toBeGreaterThan(3);
    expect(laidCoords[laidCoords.length - 1]!.y).toBeGreaterThan(scene.waterY);

    const pose = cockPose(sample, 0.45);
    expect(pose.linePath.startsWith(`M ${pose.stemTop.x.toFixed(2)} ${pose.stemTop.y.toFixed(2)}`)).toBe(true);
    expect(pose.stemTip.y).toBeGreaterThan(scene.waterY);
    const coords = pathPoints(pose.linePath);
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
    expect(segmentPlanFor(heavy).bulkSettleMs).toBeLessThan(segmentPlanFor(light).bulkSettleMs);
    const heavyPlan = planFall(heavy.shot, heavy.depthMm, heavy.pattern, fallContext(heavy));
    const lightPlan = planFall(light.shot, light.depthMm, light.pattern, fallContext(light));
    expect(heavyPlan.durationScale).toBeLessThan(lightPlan.durationScale);
  });

  it("takes longer on a deeper string, and a longer hooklength takes longer to hang vertical", () => {
    const shot = [
      { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 280, group: "bulk" as const },
      { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 140, group: "dropper" as const },
    ];
    const shallow = rig({ depthMm: 700, shot });
    const deep = rig({ depthMm: 2100, shot });
    const longFree = rig({
      depthMm: 1371.6,
      shot: [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 520, group: "bulk" },
        { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 420, group: "dropper" },
      ],
    });
    const shortFree = rig({
      depthMm: 1371.6,
      shot: [
        { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 200, group: "bulk" },
        { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 60, group: "dropper" },
      ],
    });
    expect(cockMsFor(deep)).toBeGreaterThan(cockMsFor(shallow));
    expect(segmentPlanFor(longFree).hookSettleMs).toBeGreaterThan(segmentPlanFor(shortFree).hookSettleMs);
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
    expect(sag).toBeLessThan(5.5);
  });

  it("bows a slack span away from the straight chord", () => {
    const a = { x: 40, y: 80 };
    const b = { x: 48, y: 160 };
    const belly = sagBetween(a, b, 8, 5);
    expect(belly.length).toBe(4);
    expect(maxChordDeviation(belly, a, b)).toBeGreaterThan(6);
  });
});

describe("segment settle", () => {
  const depth = 1371.6;
  const bulkDroppers = [
    { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 310, group: "bulk" as const },
    { id: "b2", size: "No. 6" as const, weightG: 0.1, positionMm: 302, group: "bulk" as const },
    { id: "b3", size: "No. 4" as const, weightG: 0.2, positionMm: 294, group: "bulk" as const },
    { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 180, group: "dropper" as const },
    { id: "d2", size: "No. 10" as const, weightG: 0.04, positionMm: 120, group: "dropper" as const },
  ];
  const bulkOnly = [
    { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 300, group: "bulk" as const },
    { id: "b2", size: "No. 6" as const, weightG: 0.1, positionMm: 288, group: "bulk" as const },
    { id: "b3", size: "No. 6" as const, weightG: 0.1, positionMm: 276, group: "bulk" as const },
  ];

  it("gives the bulk a faster terminal speed than a dropper or a bare hooklength", () => {
    const bulkSpeed = terminalVelocity(0.3, shotDragArea(0.3, "bulk"));
    const dropSpeed = terminalVelocity(0.04, shotDragArea(0.04, "dropper"));
    const hookSpeed = terminalVelocity(HOOK_MASS_G, shotDragArea(HOOK_MASS_G, "dropper") * 4);
    expect(dropSpeed / bulkSpeed).toBeGreaterThan(0.35);
    expect(dropSpeed / bulkSpeed).toBeLessThan(0.55);
    expect(hookSpeed / bulkSpeed).toBeGreaterThan(0.12);
    expect(hookSpeed / bulkSpeed).toBeLessThan(0.3);
  });

  it("settles the bulk first, then droppers, then the unshotted hooklength", () => {
    const sample = rig({ depthMm: depth, pattern: "bulk-plus-droppers", shot: bulkDroppers });
    const plan = segmentPlanFor(sample);
    const bulk = plan.shots.find((shot) => shot.id === "b1")!;
    const drop = plan.shots.find((shot) => shot.id === "d2")!;
    expect(plan.bulkSettleMs).toBeGreaterThanOrEqual(780);
    expect(plan.bulkSettleMs).toBeLessThanOrEqual(1250);
    expect(drop.settleMs).toBeGreaterThanOrEqual(1750);
    expect(drop.settleMs).toBeLessThanOrEqual(2550);
    expect(plan.hookSettleMs).toBeGreaterThan(drop.settleMs);
    expect(plan.hookSettleMs).toBeGreaterThanOrEqual(3400);
    expect(plan.hookSettleMs).toBeLessThanOrEqual(4800);
    expect(plan.hasUnshottedHooklength).toBe(true);
    expect(bulk.settleMs).toBeLessThan(drop.settleMs);
    expect(plan.hookSettleMs).toBeGreaterThan(plan.bulkSettleMs + 2000);
  });

  it("keeps the hooklength angled after the float has cocked", () => {
    const sample = rig({ depthMm: depth, pattern: "bulk-plus-droppers", shot: bulkDroppers });
    const plan = segmentPlanFor(sample);
    const scene = sceneFor(sample);
    const cockEnd = 700 + plan.bulkSettleMs;
    const midHook = poseAt({
      rig: sample,
      scene,
      elapsedMs: cockEnd + 200,
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
    });
    expect(midHook.phase === "settling" || midHook.phase === "settled").toBe(true);
    expect(Math.abs(midHook.rotationDeg)).toBeLessThan(8);
    expect(midHook.hook.x).toBeGreaterThan(midHook.shots[midHook.shots.length - 1]!.x + 18);
    expect(hookSwingProgress(plan, plan.bulkSettleMs + 200)).toBeLessThan(0.45);
    expect(shotSwingProgress(plan, "b1", plan.bulkSettleMs + 200)).toBeGreaterThan(0.95);

    const later = poseAt({
      rig: sample,
      scene,
      elapsedMs: 700 + 2500,
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
    });
    // Still settling: not fully vertical, and not crumpled back onto the shot.
    const lastLater = later.shots[later.shots.length - 1]!;
    expect(later.hook.x).toBeGreaterThan(lastLater.x - 2);
    expect(later.hook.y).toBeGreaterThan(lastLater.y + 4);
    expect(hookSwingProgress(plan, 2500)).toBeLessThan(0.92);
  });

  it("damps the mainline harder than the free hooklength", () => {
    const above = angularDampingK(0.35, shotDragArea(0.3, "bulk"));
    const free = angularDampingK(HOOK_MASS_G, lineDragArea(200, 0.14) + shotDragArea(HOOK_MASS_G, "dropper"));
    expect(above).toBeGreaterThan(2.8);
    expect(above).toBeLessThanOrEqual(4.2);
    expect(free).toBeGreaterThanOrEqual(0.65);
    expect(free).toBeLessThanOrEqual(0.95);
    expect(above).toBeGreaterThan(free * 2.5);
  });

  it("still finishes a bulk-only rig, and skips the long billow when shot sit on the hook", () => {
    const only = rig({ depthMm: depth, pattern: "bulk-only", shot: bulkOnly });
    const onlyPlan = segmentPlanFor(only);
    expect(onlyPlan.bulkSettleMs).toBeLessThanOrEqual(1250);
    expect(onlyPlan.hookSettleMs).toBeGreaterThan(onlyPlan.bulkSettleMs);
    expect(onlyPlan.hasUnshottedHooklength).toBe(true);

    const onHook = rig({
      depthMm: depth,
      pattern: "bulk-only",
      shot: [{ id: "b1", size: "No. 6", weightG: 0.2, positionMm: 18, group: "bulk" }],
      hooklength: { lengthMm: 25.4, line: { source: "manual", diameterMm: 0.14 } },
    });
    const tight = segmentPlanFor(onHook);
    expect(tight.hasUnshottedHooklength).toBe(false);
    expect(tight.hookSettleMs).toBeLessThan(1600);
  });

  it("reaches the settled pose only after the hooklength has finished, while Cocked follows the bulk", () => {
    const sample = rig({ depthMm: depth, pattern: "bulk-plus-droppers", shot: bulkDroppers });
    const plan = segmentPlanFor(sample);
    const scene = sceneFor(sample);
    const afterBulk = poseAt({
      rig: sample,
      scene,
      elapsedMs: 700 + plan.bulkSettleMs + 900,
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
    });
    expect(afterBulk.phase).toBe("settled");
    expect(afterBulk.rotationDeg).toBe(0);
    expect(afterBulk.hook.x).toBeGreaterThan(scene.lineX + 4);

    const end = settledPose(sample);
    expect(end.pose.hook.x).toBeCloseTo(scene.lineX, 5);
    expect(segmentProgress(plan.hookSettleMs, plan.hookSettleMs)).toBeGreaterThanOrEqual(0.98);
    expect(introDurationFor(sample)).toBeGreaterThan(700 + plan.hookSettleMs - 1);
  });

  it("plans strung and olivette falls without a shared global clock", () => {
    const strung = planSegments(
      [
        { id: "s1", size: "No. 8", weightG: 0.06, positionMm: 240, group: "strung" },
        { id: "s2", size: "No. 8", weightG: 0.06, positionMm: 160, group: "strung" },
        { id: "s3", size: "No. 8", weightG: 0.06, positionMm: 90, group: "strung" },
      ],
      {
        depthMm: depth,
        pattern: "strung",
        mainlineMm: 0.16,
        hooklengthMm: 101.6,
        hooklengthLineMm: 0.14,
        allowanceG: 0.02,
      },
    );
    expect(strung.shots[0]!.settleMs).toBeLessThan(strung.shots[2]!.settleMs);
    expect(strung.hookSettleMs).toBeGreaterThan(strung.shots[2]!.settleMs);

    const olive = planSegments(
      [{ id: "olive", weightG: 0.3, positionMm: 280, group: "olivette", olivetteMarkingG: 0.3 }],
      {
        depthMm: depth,
        pattern: "olivette",
        mainlineMm: 0.16,
        hooklengthMm: 101.6,
        hooklengthLineMm: 0.14,
        allowanceG: 0.02,
      },
    );
    expect(olive.bulkSettleMs).toBeLessThanOrEqual(1250);
    expect(olive.hookSettleMs).toBeGreaterThan(olive.bulkSettleMs + 1800);
  });
});

describe("cocking tension", () => {
  const depth = 1371.6;
  const bulkLow = [
    { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 310, group: "bulk" as const },
    { id: "b2", size: "No. 6" as const, weightG: 0.1, positionMm: 302, group: "bulk" as const },
    { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 180, group: "dropper" as const },
  ];
  const bulkHigh = bulkLow.map((shot) => ({ ...shot, positionMm: shot.positionMm + 280 }));

  it("treats a bulk close to the float as a short reach, and a low bulk as a long reach", () => {
    expect(bulkReach(depth, 620)).toBeLessThan(bulkReach(depth, 300));
    expect(bulkReach(depth, depth)).toBe(0);
    expect(bulkReach(depth, 0)).toBe(1);
    expect(cockDelayScale(0.2)).toBeLessThan(cockDelayScale(0.8));
  });

  it("cocks a high bulk sooner and with a smaller dip than the same bulk pushed low", () => {
    const high = rig({ depthMm: depth, shot: bulkHigh });
    const low = rig({ depthMm: depth, shot: bulkLow });
    const highTiming = cockTimingFor(high, sceneFor(high).pxPerMm);
    const lowTiming = cockTimingFor(low, sceneFor(low).pxPerMm);
    expect(highTiming.tautMs).toBeLessThan(lowTiming.tautMs);
    expect(highTiming.dipPx).toBeLessThan(lowTiming.dipPx);
    expect(cockMsFor(high)).toBeLessThan(cockMsFor(low));
  });

  it("keeps the float tilted while the line is slack, and upright only after the line pulls taut", () => {
    const sample = rig({ depthMm: depth, shot: bulkLow });
    const timing = cockTimingFor(sample, sceneFor(sample).pxPerMm);
    const slack = cockPoseAt(timing.tautMs - 80, false, timing, 0.6);
    expect(slack.phase).toBe("cocking");
    expect(slack.taut).toBe(false);
    expect(Math.abs(slack.rotationDeg)).toBeGreaterThanOrEqual(SLACK_TILT_MIN);
    expect(Math.abs(slack.rotationDeg)).toBeLessThanOrEqual(SLACK_TILT_MAX + 8);
    expect(lineTaut(0.6)).toBe(false);
    expect(Math.abs(slackTiltDeg(0))).toBe(SLACK_TILT_MAX);
    expect(Math.abs(slackTiltDeg(1))).toBe(SLACK_TILT_MIN);

    const justTaut = cockPoseAt(timing.tautMs, false, timing, 0.99);
    expect(justTaut.taut).toBe(true);
    expect(justTaut.phase).toBe("settling");
    expect(timing.dipPx).toBeGreaterThan(3);
    const dipped = poseAt({
      rig: sample,
      scene: sceneFor(sample),
      elapsedMs: timing.tautMs + 180,
      reducedMotion: false,
      playing: false,
      waterPhase: 0,
    });
    const settled = settledPose(sample);
    expect(dipped.floatTop).toBeGreaterThan(settled.pose.floatTop + 3);
    const upright = cockPoseAt(timing.tautMs + 200, false, timing, 1);
    expect(upright.rotationDeg).toBe(0);
  });

  it("rebounds the dip with the cocking spring and finishes at the settled height", () => {
    const dip = dipPx(0.22, 0.7);
    expect(dip).toBeGreaterThanOrEqual(4);
    expect(dip).toBeLessThanOrEqual(8 * 1.35);
    expect(dipPx(0.22, 0.85)).toBeGreaterThan(dipPx(0.22, 0.2));
    expect(COCK_STIFFNESS).toBe(220);
    expect(COCK_DAMPING).toBe(14);
    const samples: number[] = [];
    const window = reboundMs(dip);
    for (let ms = 0; ms <= window; ms += 16) samples.push(cockSpringOffset(ms, dip));
    expect(samples[0]).toBeGreaterThan(3);
    expect(Math.min(...samples)).toBeLessThan(samples[0]!);
    expect(cockSpringOffset(window, dip)).toBe(0);
    expect(cockSpringOffset(window + 400, dip)).toBe(0);
  });

  it("swings the lead shot on an arc from the surface, then ends on the settled point", () => {
    const laid = { x: 180, y: 90 };
    const settled = { x: 120, y: 250 };
    const start = pendulumPoint(laid, settled, 0);
    const mid = pendulumPoint(laid, settled, 0.45);
    const end = pendulumPoint(laid, settled, 1);
    expect(start.x).toBeCloseTo(laid.x, 5);
    expect(start.y).toBeCloseTo(laid.y, 5);
    expect(end.x).toBeCloseTo(settled.x, 5);
    expect(end.y).toBeCloseTo(settled.y, 5);
    // Halfway through the swing the shot is still well out from the settled line.
    expect(mid.x).toBeGreaterThan(settled.x + 18);
    expect(mid.y).toBeGreaterThan(laid.y + 8);
    expect(mid.y).toBeLessThan(settled.y - 8);
  });

  it("starts the fall with shot on the surface, and skips the dip when motion is reduced", () => {
    const sample = rig({ depthMm: depth, shot: bulkLow });
    const scene = sceneFor(sample);
    const laid = poseAt({
      rig: sample,
      scene,
      elapsedMs: 80,
      reducedMotion: false,
      playing: true,
      waterPhase: 0,
    });
    for (const shot of laid.shots) {
      expect(shot.y).toBeGreaterThanOrEqual(scene.waterY);
      expect(shot.y).toBeLessThan(scene.waterY + 8);
    }
    expect(laid.rotationDeg).toBeLessThan(-60);

    const reduced = poseAt({
      rig: sample,
      scene,
      elapsedMs: 0,
      reducedMotion: true,
      playing: false,
      waterPhase: 0,
    });
    expect(reduced.phase).toBe("settled");
    expect(reduced.rotationDeg).toBe(0);
    const buoyancy = checkBuoyancy(sample.shot, sample.float.capacityG, sample.allowanceG);
    const waterline = presentationWaterline(buoyancy.state, buoyancy, scene.float.bristleLength, scene.float.bodyLength);
    expect(reduced.floatTop).toBeCloseTo(scene.waterY - waterline, 5);
  });

  it("ends a dipped cock on the engine waterline, including a sitting-low rig", () => {
    const lowShot = [{ id: "s", size: "SSG" as const, weightG: 1.6, positionMm: 200, group: "bulk" as const }];
    const sample = rig({ shot: lowShot });
    const buoyancy = checkBuoyancy(sample.shot, sample.float.capacityG, sample.allowanceG);
    expect(buoyancy.state).toBe("sitting-low");
    const { scene, pose } = settledPose(sample);
    const waterline = presentationWaterline("sitting-low", buoyancy, scene.float.bristleLength, scene.float.bodyLength);
    expect(waterline).toBeLessThan(0);
    expect(pose.phase).toBe("settled");
    expect(pose.rotationDeg).toBe(0);
    // The animation scene already places a sitting-low float on its drawn waterline.
    expect(pose.floatTop).toBeCloseTo(scene.floatTop, 5);
    expect(pose.floatTop).toBeGreaterThanOrEqual(scene.waterY - 0.4);
  });

  it("still leads with the olivette, the bulk, or the lowest strung shot", () => {
    expect(leadShot([{ id: "o", weightG: 0.3, positionMm: 200, group: "olivette", olivetteMarkingG: 0.3 }], "olivette")?.id).toBe("o");
    expect(
      leadShot(
        [
          { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 280, group: "bulk" },
          { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 120, group: "dropper" },
        ],
        "bulk-plus-droppers",
      )?.id,
    ).toBe("b1");
    expect(
      leadShot(
        [
          { id: "s1", size: "No. 8", weightG: 0.06, positionMm: 220, group: "strung" },
          { id: "s2", size: "No. 8", weightG: 0.06, positionMm: 140, group: "strung" },
        ],
        "strung",
      )?.id,
    ).toBe("s2");
    const plan = planFall(bulkLow, depth, "bulk-plus-droppers");
    const timing = cockTiming({
      depthMm: depth,
      shot: bulkLow,
      pattern: "bulk-plus-droppers",
      plan,
      cockMs: 2200,
      pxPerMm: 0.22,
    });
    expect(timing.tautMs).toBeGreaterThan(700);
    expect(timing.reboundMs).toBeGreaterThan(200);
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

describe("hooklength unfurl shape", () => {
  const depth = 1371.6;
  const bulkDroppers = [
    { id: "b1", size: "No. 6" as const, weightG: 0.1, positionMm: 310, group: "bulk" as const },
    { id: "b2", size: "No. 6" as const, weightG: 0.1, positionMm: 302, group: "bulk" as const },
    { id: "b3", size: "No. 4" as const, weightG: 0.2, positionMm: 294, group: "bulk" as const },
    { id: "d1", size: "No. 10" as const, weightG: 0.04, positionMm: 180, group: "dropper" as const },
    { id: "d2", size: "No. 10" as const, weightG: 0.04, positionMm: 120, group: "dropper" as const },
  ];

  it("starts near horizontal and straightens without kinks or reversals", () => {
    const origin = { x: 120, y: 80 };
    const tipLaid = { x: 220, y: 86 };
    const tipSettled = { x: 122, y: 280 };
    const bows: number[] = [];
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = unfurlHooklength({
        origin,
        tipLaid,
        tipSettled,
        progress,
        joinFraction: 0.35,
        steps: 6,
      });
      const chain = [origin, ...pose.mid, pose.tip];
      expect(yMonotonicDown(chain)).toBe(true);
      expect(turnsBounded(chain, (95 * Math.PI) / 180)).toBe(true);
      expect(relativeBow(chain)).toBeLessThan(0.35);
      bows.push(pose.bowPx);
      // Join stays on the free span, not off to the side as a hinge.
      expect(pose.join.x).toBeGreaterThanOrEqual(Math.min(origin.x, pose.tip.x) - 1);
      expect(pose.join.x).toBeLessThanOrEqual(Math.max(origin.x, pose.tip.x) + pose.bowPx + 1);
    }
    // Bow decays as the free end hangs up.
    expect(bows[0]!).toBeGreaterThan(bows[2]!);
    expect(bows[2]!).toBeGreaterThanOrEqual(bows[4]!);
    expect(unfurlBowPx(0, 120)).toBeGreaterThan(unfurlBowPx(1, 120));
  });

  it("keeps the free hooklength smooth in the live pose at settle timestamps", () => {
    const samples = [
      rig({
        depthMm: depth,
        pattern: "bulk-plus-droppers",
        shot: bulkDroppers,
        hooklength: { lengthMm: 152.4, line: { source: "manual", diameterMm: 0.14 } },
      }),
      rig({
        depthMm: depth,
        pattern: "bulk-only",
        shot: [{ id: "b1", size: "No. 6", weightG: 0.1, positionMm: 200, group: "bulk" }],
        hooklength: { lengthMm: 50.8, line: { source: "manual", diameterMm: 0.14 } },
      }),
      rig({
        depthMm: depth,
        pattern: "bulk-plus-droppers",
        shot: [
          { id: "b1", size: "No. 6", weightG: 0.1, positionMm: 40, group: "bulk" },
          { id: "d1", size: "No. 10", weightG: 0.04, positionMm: 18, group: "dropper" },
        ],
        hooklength: { lengthMm: 25.4, line: { source: "manual", diameterMm: 0.14 } },
      }),
    ];
    for (const sample of samples) {
      const scene = sceneFor(sample);
      for (const elapsed of [700, 700 + 500, 700 + 1000, 700 + 2000, 700 + 3000, 700 + 5000]) {
        const pose = poseAt({
          rig: sample,
          scene,
          elapsedMs: elapsed,
          reducedMotion: false,
          playing: false,
          waterPhase: 0,
        });
        const last = pose.shots[pose.shots.length - 1] ?? pose.stemTip;
        // When a shot sits on the hooklength, the join knot is above that shot.
        // The free-end shape under test is last-shot → hook.
        const chain =
          pose.join.y + 0.5 >= last.y ? [last, pose.join, pose.hook] : [last, pose.hook];
        expect(yMonotonicDown(chain)).toBe(true);
        expect(turnsBounded(chain, (110 * Math.PI) / 180)).toBe(true);
        if (pose.join.y + 0.5 >= last.y) {
          const lo = Math.min(last.x, pose.hook.x) - 14;
          const hi = Math.max(last.x, pose.hook.x) + 14;
          expect(pose.join.x).toBeGreaterThanOrEqual(lo);
          expect(pose.join.x).toBeLessThanOrEqual(hi);
        }
      }
    }
  });
});

describe("animation hook size", () => {
  it("scales the animation hook from millimetres with a floor below the still drawing", () => {
    expect(ANIMATION_MIN_HOOK_PX).toBeLessThan(MIN_HOOK_PX);
    expect(DRAWING_TOLERANCE.animationMinHookPx).toBe(ANIMATION_MIN_HOOK_PX);

    for (const size of [12, 16, 18] as const) {
      const sample = rig({ hook: { source: "manual", size, barb: "barbless", pattern: "wide gape" } });
      const scene = sceneFor(sample);
      const hookMm = hookOverallMm(sample.hook);
      const truePx = hookMm * scene.pxPerMm;
      const extent = hookExtent(hookShape(sample.hook), size);
      const drawnPx = scene.hookScale * extent;
      // Default RigHook drawScale of 1 is the design extent — far too large for the card.
      expect(scene.hookScale).toBeLessThan(0.7);
      expect(drawnPx).toBeGreaterThan(4);
      expect(drawnPx).toBeLessThanOrEqual(MIN_HOOK_PX + 2);
      const slack = Math.max(DRAWING_TOLERANCE.sizePx, drawnPx * DRAWING_TOLERANCE.sizeRel);
      if (truePx >= ANIMATION_MIN_HOOK_PX && hookOverallMm({ ...sample.hook, size: 16 }) * scene.pxPerMm >= ANIMATION_MIN_HOOK_PX) {
        expect(Math.abs(drawnPx - truePx)).toBeLessThanOrEqual(slack);
      }
    }
    const size12 = sceneFor(rig({ hook: { source: "manual", size: 12, barb: "barbless", pattern: "wide gape" } }));
    const size18 = sceneFor(rig({ hook: { source: "manual", size: 18, barb: "barbless", pattern: "wide gape" } }));
    expect(size12.hookScale * hookExtent(hookShape({ pattern: "wide gape" }), 12)).toBeGreaterThan(
      size18.hookScale * hookExtent(hookShape({ pattern: "wide gape" }), 18) + 0.8,
    );
    // Above the floor, a size-12 hook draws larger in pixels than a size-18.
    const pxPerMm = 2;
    const profile = hookShape({ pattern: "wide gape" });
    const big = hookDrawScale({ size: 12, pattern: "wide gape" }, pxPerMm, ANIMATION_MIN_HOOK_PX);
    const small = hookDrawScale({ size: 18, pattern: "wide gape" }, pxPerMm, ANIMATION_MIN_HOOK_PX);
    expect(big * hookExtent(profile, 12)).toBeGreaterThan(small * hookExtent(profile, 18));
  });
});
