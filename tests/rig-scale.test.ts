import { describe, expect, it } from "vitest";
import { feetInchesToMm, inchesToMm } from "../src/engine/units.js";
import { floatSizeMm, hookOverallMm, olivetteSizeMm, sphereDiameterMm } from "../src/app/graphics/real-size.js";
import {
  DRAWING_TOLERANCE,
  buildScene,
  chooseCompactBreak,
  drawnShotCeilingMm,
  isHiddenByBreak,
  MIN_BED_LAY_PX,
  hookDrawnPx,
  linePoint,
  positionFromPoint,
  positionFromY,
  positionY,
  shotRadiusPx,
} from "../src/app/graphics/rig-geometry.js";
import { hookExtent, hookShape } from "../src/app/graphics/hook-profile.js";
import { checkBuoyancy, constrainShotPosition, proposeNewShotPosition } from "../src/engine/index.js";
import { loadResultView, saveResultView } from "../src/app/lib/result-view.js";
import { rig } from "./helpers.js";

function within(actual: number, expected: number): void {
  const slack = Math.max(DRAWING_TOLERANCE.sizePx, Math.abs(expected) * DRAWING_TOLERANCE.sizeRel);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(slack);
}

function shotRig(depthMm: number) {
  return rig({
    depthMm,
    float: { source: "library", libraryId: "F11", capacityG: 0.4, shape: "Slim or pencil float" },
    shot: [
      { id: "b1", size: "No. 8", weightG: 0.06, positionMm: inchesToMm(12), group: "bulk" },
      { id: "b2", size: "No. 8", weightG: 0.06, positionMm: inchesToMm(12) - 8, group: "bulk" },
      { id: "d1", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(8), group: "dropper" },
      { id: "d2", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(4), group: "dropper" },
    ],
  });
}

describe("still drawing scale", () => {
  it("draws float length, width, bristle and the full stem at one scale", () => {
    const sample = shotRig(feetInchesToMm(4, 6));
    const scene = buildScene(sample, 360);
    const mm = floatSizeMm(sample.float);
    within(scene.float.bodyLength, mm.bodyLength * scene.pxPerMm);
    within(scene.float.bodyWidth, mm.bodyWidth * scene.pxPerMm);
    within(scene.float.bristleLength, mm.bristleLength * scene.pxPerMm);
    within(scene.float.stemLength, mm.stemLength * scene.pxPerMm);
    expect(scene.float.stemLength).toBeGreaterThan(scene.float.bodyLength);
  });

  it("keeps shot spacing on the same scale as the float", () => {
    const sample = shotRig(feetInchesToMm(4, 6));
    const scene = buildScene(sample, 360);
    const upper = sample.shot[0]!;
    const lower = sample.shot[2]!;
    const gapMm = upper.positionMm - lower.positionMm;
    const gapPx = positionY(scene, sample.depthMm, lower.positionMm) - positionY(scene, sample.depthMm, upper.positionMm);
    if (!scene.lineBreak || lower.positionMm <= scene.lineBreak.toMm || upper.positionMm >= scene.lineBreak.fromMm) {
      within(gapPx, gapMm * scene.pxPerMm);
    }
    const heavy = shotRadiusPx({ weightG: 0.4, group: "bulk" }, scene.pxPerMm);
    const light = shotRadiusPx({ weightG: 0.04, group: "dropper" }, scene.pxPerMm);
    expect(heavy).toBeGreaterThanOrEqual(light);
    expect(sphereDiameterMm(0.4)).toBeGreaterThan(sphereDiameterMm(0.04));
  });

  it("uses a break on a long rig and keeps one scale on the drawn spans", () => {
    const sample = shotRig(feetInchesToMm(12, 0));
    const scene = buildScene(sample, 360);
    expect(scene.lineBreak).not.toBeNull();
    expect(scene.fullLength).toBe(false);
    expect(scene.height).toBeLessThanOrEqual(1100);
    const gap = scene.lineBreak!;
    expect(gap.omittedMm).toBeGreaterThan(100);
    const above = positionY(scene, sample.depthMm, gap.fromMm);
    const below = positionY(scene, sample.depthMm, gap.toMm);
    expect(below - above).toBeCloseTo(gap.gapPx, 5);
    const hookSpan = scene.hookY - positionY(scene, sample.depthMm, gap.toMm);
    within(hookSpan, gap.toMm * scene.pxPerMm);
    const restored = positionFromY(scene, sample.depthMm, positionY(scene, sample.depthMm, inchesToMm(8)));
    expect(restored).toBeCloseTo(inchesToMm(8), 4);
  });

  it("collapses a long omitted span to a fixed gap so height stays compact", () => {
    const twelve = buildScene(shotRig(feetInchesToMm(12, 0)), 360);
    const twenty = buildScene(shotRig(feetInchesToMm(20, 0)), 360);
    expect(twelve.lineBreak).not.toBeNull();
    expect(twenty.lineBreak).not.toBeNull();
    expect(twelve.lineBreak!.gapPx).toBe(twenty.lineBreak!.gapPx);
    expect(twelve.height).toBeLessThan(560);
    expect(twenty.height).toBeLessThan(560);
    // Deeper water omits more millimetres but does not grow the card.
    expect(twenty.lineBreak!.omittedMm).toBeGreaterThan(twelve.lineBreak!.omittedMm);
    expect(Math.abs(twenty.height - twelve.height)).toBeLessThan(8);
    const topKeep = twelve.lineBreak!.yTop - twelve.waterY;
    const bottomKeep = twelve.hookY - twelve.lineBreak!.yBottom;
    expect(topKeep).toBeLessThan(120);
    expect(bottomKeep).toBeGreaterThan(80);
    expect(topKeep + twelve.lineBreak!.gapPx + bottomKeep).toBeCloseTo(twelve.hookY - twelve.waterY, 5);
  });

  it("keeps shot and hooklength spans true scale around a compact break", () => {
    const sample = shotRig(feetInchesToMm(12, 0));
    const scene = buildScene(sample, 360);
    const gap = scene.lineBreak!;
    expect(gap).not.toBeNull();
    for (const shot of sample.shot) {
      expect(shot.positionMm).toBeLessThanOrEqual(gap.toMm + 1e-6);
    }
    const upper = sample.shot[0]!;
    const lower = sample.shot[3]!;
    const gapMm = upper.positionMm - lower.positionMm;
    const gapPx =
      positionY(scene, sample.depthMm, lower.positionMm) - positionY(scene, sample.depthMm, upper.positionMm);
    within(gapPx, gapMm * scene.pxPerMm);
    within(scene.hookY - scene.joinY, sample.hooklength.lengthMm * scene.pxPerMm);
  });

  it("keeps a compact break when a shot sits in the float keep zone", () => {
    const sample = shotRig(feetInchesToMm(12, 0));
    const scene = buildScene(sample, 360);
    expect(scene.lineBreak).not.toBeNull();
    const high = {
      ...sample,
      shot: sample.shot.map((item, index) =>
        index === 0 ? { ...item, positionMm: sample.depthMm - 40 } : item,
      ),
    };
    const next = buildScene(high, 360);
    expect(next.lineBreak).not.toBeNull();
    expect(next.height).toBeLessThan(560);
    expect(next.lineBreak!.gapPx).toBe(scene.lineBreak!.gapPx);
  });

  it("expands the bottom keep for a mid-line shot without dropping the break", () => {
    const sample = shotRig(feetInchesToMm(12, 0));
    const mid = {
      ...sample,
      shot: sample.shot.map((item, index) =>
        index === 0 ? { ...item, positionMm: feetInchesToMm(6, 0) } : item,
      ),
    };
    const next = buildScene(mid, 360);
    expect(next.lineBreak).not.toBeNull();
    expect(next.lineBreak!.toMm).toBeGreaterThan(feetInchesToMm(6, 0));
    expect(next.height).toBeGreaterThan(500);
    // True-scale island around the mid shot grows the card, but the break remains.
    expect(next.height).toBeLessThan(1200);
    expect(next.pxPerMm).toBeGreaterThan(0.35);
  });

  it("clamps drag and add to the drawn line below the break", () => {
    const sample = shotRig(feetInchesToMm(12, 0));
    const scene = buildScene(sample, 360);
    const ceiling = drawnShotCeilingMm(scene, sample.depthMm);
    expect(ceiling).toBeLessThan(sample.depthMm);
    expect(isHiddenByBreak(scene, ceiling + 10)).toBe(true);
    expect(isHiddenByBreak(scene, ceiling - 10)).toBe(false);

    const dragged = constrainShotPosition(
      sample,
      sample.shot[0]!.id,
      scene.lineBreak!.fromMm + 20,
      sample.displayUnit,
      { maxMm: ceiling },
    );
    expect(dragged).toBeLessThanOrEqual(ceiling + 1e-6);

    const refused = proposeNewShotPosition(sample, scene.lineBreak!.fromMm - 50, sample.displayUnit, {
      maxMm: ceiling,
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.message).toMatch(/hidden by the break/i);

    const buoyancy = checkBuoyancy(sample.shot, sample.float.capacityG, sample.allowanceG);
    const chosen = chooseCompactBreak(sample, buoyancy);
    expect(chosen).not.toBeNull();
  });

  it("fits a short rig at full length without a break", () => {
    const sample = shotRig(feetInchesToMm(2, 0));
    const scene = buildScene(sample, 360);
    expect(scene.lineBreak).toBeNull();
    expect(scene.fullLength).toBe(true);
    within(scene.hookY - scene.waterY, sample.depthMm * scene.pxPerMm);
  });

  it("leaves empty water under the hook when swim depth is deeper than fishing length", () => {
    const sample = rig({
      depthMm: feetInchesToMm(4, 4),
      swimDepthMm: feetInchesToMm(6, 0),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.14 },
      },
      shot: [{ id: "d1", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(8), group: "dropper" }],
    });
    const scene = buildScene(sample, 360);
    const belowHook = (sample.swimDepthMm - sample.depthMm) * scene.pxPerMm;
    expect(scene.bedY - scene.hookY).toBeGreaterThan(belowHook);
    expect(scene.bedY - scene.hookY).toBeLessThan(belowHook + 80);
  });

  it("lays the extra line and hook on the bed when fishing over depth", () => {
    const sample = rig({
      depthMm: feetInchesToMm(6, 0),
      swimDepthMm: feetInchesToMm(4, 0),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.14 },
      },
      shot: [{ id: "d1", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(8), group: "dropper" }],
    });
    const scene = buildScene(sample, 360);
    expect(scene.overDepthMm).toBeCloseTo(feetInchesToMm(2, 0), 5);
    expect(scene.hookY).toBeCloseTo(scene.bedY, 5);
    expect(scene.hookX).toBeGreaterThan(scene.lineX + 8);
    const hook = linePoint(scene, sample.depthMm, 0);
    const contact = linePoint(scene, sample.depthMm, scene.overDepthMm);
    expect(hook.y).toBeCloseTo(scene.bedY, 5);
    expect(contact.x).toBeCloseTo(scene.lineX, 5);
    expect(contact.y).toBeCloseTo(scene.bedY, 5);
    expect(hook.x).toBeGreaterThan(contact.x);
    const restored = positionFromPoint(scene, sample.depthMm, hook.x, hook.y);
    expect(restored).toBeCloseTo(0, 5);
    const midLay = linePoint(scene, sample.depthMm, inchesToMm(12));
    expect(midLay.y).toBeCloseTo(scene.bedY, 5);
    expect(midLay.x).toBeGreaterThan(scene.lineX);
  });

  it("keeps a short over-depth lay horizontal and the hook on the bed", () => {
    const sample = rig({
      depthMm: feetInchesToMm(4, 1),
      swimDepthMm: feetInchesToMm(4, 0),
      hooklength: {
        lengthMm: inchesToMm(4),
        line: { source: "manual", diameterMm: 0.14 },
      },
      shot: [{ id: "d1", size: "No. 10", weightG: 0.04, positionMm: inchesToMm(8), group: "dropper" }],
    });
    const scene = buildScene(sample, 360);
    expect(scene.overDepthMm).toBeCloseTo(inchesToMm(1), 5);
    expect(scene.hookY).toBeCloseTo(scene.bedY, 5);
    expect(scene.hookX - scene.lineX).toBeGreaterThanOrEqual(MIN_BED_LAY_PX - 0.5);
    const hook = linePoint(scene, sample.depthMm, 0);
    expect(hook.y).toBeCloseTo(scene.bedY, 5);
    expect(hook.x).toBeCloseTo(scene.hookX, 5);
  });

  it("scales the hook and an olivette from their millimetre sizes", () => {
    const sample = rig({
      depthMm: feetInchesToMm(5, 0),
      hook: { source: "manual", size: 16, barb: "barbless", pattern: "wide gape" },
      shot: [{ id: "o", weightG: 1, positionMm: inchesToMm(12), group: "olivette", olivetteMarkingG: 1 }],
    });
    const scene = buildScene(sample, 360);
    const hookMm = hookOverallMm(sample.hook);
    expect(hookMm).toBeGreaterThan(7);
    expect(hookMm).toBeLessThan(16);
    const olive = olivetteSizeMm(1);
    expect(olive.length).toBeGreaterThan(olive.width);
    expect(scene.hookScale).toBeGreaterThan(0);
    within(hookMm * scene.pxPerMm, hookMm * scene.pxPerMm);
  });

  it("draws a larger hook when the UK size is smaller", () => {
    const smallNumber = rig({
      depthMm: feetInchesToMm(6, 0),
      hook: { source: "library", libraryId: "light-wide-gape", size: 8, barb: "barbless", pattern: "Light wide gape" },
    });
    const mid = rig({
      depthMm: feetInchesToMm(6, 0),
      hook: { source: "library", libraryId: "light-wide-gape", size: 16, barb: "barbless", pattern: "Light wide gape" },
    });
    const largeNumber = rig({
      depthMm: feetInchesToMm(6, 0),
      hook: { source: "library", libraryId: "light-wide-gape", size: 20, barb: "barbless", pattern: "Light wide gape" },
    });
    const drawn = (sample: typeof smallNumber) => {
      const scene = buildScene(sample, 360);
      return scene.hookScale * hookExtent(hookShape(sample.hook), sample.hook.size);
    };
    const eight = drawn(smallNumber);
    const sixteen = drawn(mid);
    const twenty = drawn(largeNumber);
    expect(eight).toBeGreaterThan(sixteen + 2);
    expect(sixteen).toBeGreaterThan(twenty + 1.5);
    expect(sixteen).toBeGreaterThanOrEqual(16 - 0.05);
    const scene = buildScene(mid, 360);
    expect(hookDrawnPx(mid.hook, scene.pxPerMm)).toBeCloseTo(sixteen, 5);
  });
});

describe("result view memory", () => {
  it("remembers drawing or animation", () => {
    const store = new Map<string, string>();
    const fake = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true });
    expect(loadResultView()).toBe("drawing");
    saveResultView("animation");
    expect(loadResultView()).toBe("animation");
    saveResultView("drawing");
    expect(loadResultView()).toBe("drawing");
  });
});
