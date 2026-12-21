import type { Rig, ShotItem } from "../../engine/index.js";
import {
  ANIMATION_MIN_HOOK_PX,
  buildScene,
  hookDrawScale,
  linePoint,
  positionY,
  type FloatMetrics,
  type RigScene,
} from "../graphics/rig-geometry.js";
import { hookOverallMm } from "../graphics/real-size.js";
import {
  bulkReach,
  cockDelayScale,
  cockPoseAt,
  cockSpringOffset,
  cockTiming,
  leadShot,
  pendulumPoint,
  SNAP_MS,
  uprightSnap,
  type CockTiming,
} from "./cock.js";
import { sagBetween, spanSag } from "./curve.js";
import { planFall, type FallContext } from "./fall.js";
import { LAID_MS, SETTLE_MS, type MotionPhase } from "./motion.js";
import { arcPoint, unfurlHooklength } from "./hooklength.js";
import {
  hookSwingProgress,
  hookTrailLag,
  planSegments,
  segmentCurveOffset,
  shotSegment,
  shotSwingProgress,
  type SegmentPlan,
} from "./segments.js";
import { idleBob, surfaceOffset } from "./water.js";

/** The animation float is smaller than the still drawing, with the same proportions. */
export const ANIMATION_FLOAT_SCALE = 0.52;

export interface Point {
  x: number;
  y: number;
}

export interface ShotPose extends Point {
  id: string;
}

export interface AnimationPose {
  phase: MotionPhase;
  floatTop: number;
  floatX: number;
  rotationDeg: number;
  pivotX: number;
  pivotY: number;
  stemTop: Point;
  stemTip: Point;
  shots: ShotPose[];
  join: Point;
  hook: Point;
  linePath: string;
  /** Strung falls are drawn as a curve through the same points. */
  lineCurve: boolean;
  labelsVisible: boolean;
  tipUnder: boolean;
  captionPhase: MotionPhase;
  cockMs: number;
}

export interface PoseInput {
  rig: Rig;
  scene: RigScene;
  elapsedMs: number;
  reducedMotion: boolean;
  playing: boolean;
  waterPhase: number;
}

function rotate(point: Point, pivot: Point, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - pivot.x;
  const dy = point.y - pivot.y;
  return {
    x: pivot.x + dx * cos - dy * sin,
    y: pivot.y + dx * sin + dy * cos,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function orderedShot(shot: readonly ShotItem[]): ShotItem[] {
  return [...shot].sort((a, b) => b.positionMm - a.positionMm || a.id.localeCompare(b.id));
}

function scaleFloat(metrics: FloatMetrics, scale: number): FloatMetrics {
  const bodyLength = metrics.bodyLength * scale;
  const bodyWidth = metrics.bodyWidth * scale;
  const bristleLength = metrics.bristleLength * scale;
  const stemLength = metrics.stemLength * scale;
  return {
    ...metrics,
    bodyLength,
    bodyWidth,
    bristleLength,
    bristleWidth: Math.max(1.5, metrics.bristleWidth * scale),
    stemLength,
    stemWidth: Math.max(1.3, metrics.stemWidth * scale),
    waterlineFromTip: metrics.waterlineFromTip * scale,
    totalLength: bristleLength + bodyLength + stemLength,
  };
}

export function sceneFor(rig: Rig): RigScene {
  const base = buildScene(rig, 360);
  // Keep the animation float readable when the still drawing is true scale.
  const readableBody = 40;
  const scale = Math.max(ANIMATION_FLOAT_SCALE, readableBody / Math.max(base.float.bodyLength, 1));
  const float = scaleFloat(base.float, Math.min(scale, 1.15));
  // Hook uses the same pxPerMm as shot and line. The still drawing's 16 px floor
  // would look oversized here, so the animation floor is lower.
  const hookScale = hookDrawScale(rig.hook, base.pxPerMm, ANIMATION_MIN_HOOK_PX);
  const lineX = base.width * 0.34;
  const hookDraw = Math.max(ANIMATION_MIN_HOOK_PX, hookOverallMm(rig.hook) * base.pxPerMm);
  return {
    ...base,
    // Leave more of the card for the trailing line.
    lineX,
    hookX: lineX + (base.hookX - base.lineX),
    // The animation hook is shorter than the still floor, so rest its bend on the bed.
    hookY: base.overDepthMm > 1e-6 ? base.bedY - hookDraw : base.hookY,
    float,
    floatTop: base.waterY - float.waterlineFromTip,
    hookScale,
  };
}

function shotY(scene: RigScene, rig: Rig, positionMm: number): number {
  return positionY(scene, rig.depthMm, positionMm);
}

function shotPoint(scene: RigScene, rig: Rig, positionMm: number): { x: number; y: number } {
  return linePoint(scene, rig.depthMm, positionMm);
}

export function fallContext(rig: Rig): FallContext {
  return {
    capacityG: rig.float.capacityG,
    allowanceG: rig.allowanceG,
    mainlineMm: rig.mainline.diameterMm,
    hooklengthMm: rig.hooklength.lengthMm,
    hooklengthLineMm: rig.hooklength.line.diameterMm,
  };
}

export function segmentPlanFor(rig: Rig): SegmentPlan {
  return planSegments(rig.shot, {
    depthMm: rig.depthMm,
    pattern: rig.pattern,
    mainlineMm: rig.mainline.diameterMm,
    hooklengthMm: rig.hooklength.lengthMm,
    hooklengthLineMm: rig.hooklength.line.diameterMm,
    allowanceG: rig.allowanceG,
  });
}

/**
 * Wall time from the start of the fall until the lead weight is down.
 * This is the cock window. Droppers and the hooklength keep moving after it.
 */
export function cockMsFor(rig: Rig): number {
  const segments = segmentPlanFor(rig);
  const lead = leadShot(rig.shot, rig.pattern);
  const reach = lead ? bulkReach(rig.depthMm, lead.positionMm) : 0.45;
  // Reach still softens a high bulk and firms a low one, without stretching
  // the bulk window past the terminal-velocity settle band.
  return segments.bulkSettleMs * (0.92 + (cockDelayScale(reach) - 1) * 0.12);
}

/** Full intro including the slow hooklength flutter after the float has cocked. */
export function fallDurationMs(rig: Rig): number {
  const segments = segmentPlanFor(rig);
  return Math.max(segments.totalFallMs, cockMsFor(rig) + SETTLE_MS);
}

export function introDurationFor(rig: Rig): number {
  return LAID_MS + fallDurationMs(rig);
}

export function cockTimingFor(rig: Rig, pxPerMm: number): CockTiming {
  const plan = planFall(rig.shot, rig.depthMm, rig.pattern, fallContext(rig));
  const segments = segmentPlanFor(rig);
  const cockMs = cockMsFor(rig);
  return cockTiming({
    depthMm: rig.depthMm,
    shot: rig.shot,
    pattern: rig.pattern,
    plan,
    cockMs,
    pxPerMm,
    bulkSettleMs: segments.bulkSettleMs,
  });
}

function surfaceY(x: number, waterY: number, phase: number, amplitude: number): number {
  return waterY + surfaceOffset(x, phase, amplitude);
}

function crossSurface(from: Point, to: Point, waterY: number, phase: number, amplitude: number): Point | null {
  const a = from.y - surfaceY(from.x, waterY, phase, amplitude);
  const b = to.y - surfaceY(to.x, waterY, phase, amplitude);
  if (a === 0 || b === 0 || a * b > 0) return null;
  const t = a / (a - b);
  const x = lerp(from.x, to.x, t);
  return { x, y: surfaceY(x, waterY, phase, amplitude) };
}

function linePoints(points: Point[], waterY: number, phase: number, amplitude: number): Point[] {
  const drawn: Point[] = [];
  for (const point of points) {
    const prev = drawn[drawn.length - 1];
    if (prev) {
      const cross = crossSurface(prev, point, waterY, phase, amplitude);
      if (cross) drawn.push(cross);
    }
    drawn.push(point);
  }
  return drawn;
}

function lineThrough(
  points: Point[],
  waterY: number,
  phase: number,
  amplitude: number,
  sag: { settled: boolean; fall: number; lineMm: number; hooklengthMm: number },
  right: number,
  /** Spans from this index onward are already shaped (free hooklength arc). */
  plainFromIndex = Number.POSITIVE_INFINITY,
  /** When set, a settled span lying on the bed stays straight so it does not bow into the mud. */
  bedY = Number.POSITIVE_INFINITY,
): string {
  const drawn = linePoints(points, waterY, phase, amplitude);
  if (drawn.length === 0) return "";
  let path = `M ${drawn[0]!.x.toFixed(2)} ${drawn[0]!.y.toFixed(2)}`;
  for (let i = 0; i < drawn.length - 1; i += 1) {
    const point = drawn[i]!;
    const next = drawn[i + 1]!;
    // The stem is the float. The fishing line starts curving once it leaves the tip.
    const alongStem = i === 0;
    const underwater = point.y >= waterY - 1 && next.y >= waterY - 1;
    const preShaped = i >= plainFromIndex;
    const onBed = sag.settled && Math.min(point.y, next.y) >= bedY - 2;
    const bow = alongStem || !underwater || preShaped || onBed ? 0 : spanSag(point, next, sag);
    const belly = bow > 0.4 ? sagBetween(point, next, bow, 5) : [];
    if (belly.length === 0) {
      path += ` L ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
      continue;
    }
    const control = belly[Math.floor(belly.length / 2)]!;
    const prev = drawn[i - 1] ?? point;
    const after = drawn[i + 2] ?? next;
    // Pull the control toward the neighbouring knots so the join at a shot stays a curve.
    let cx = Math.min(right, Math.max(8, control.x * 0.72 + ((prev.x + after.x) / 2) * 0.28));
    let cy = control.y * 0.86 + ((prev.y + after.y) / 2) * 0.14;
    // Never let a sag control climb above the span ends — that drew upward kinks
    // while the string was still trailing out near the surface.
    const topY = Math.min(point.y, next.y);
    const botY = Math.max(point.y, next.y);
    cy = Math.min(botY + bow * 0.35, Math.max(topY, cy));
    cx = Math.min(right, Math.max(Math.min(point.x, next.x) - 2, cx));
    path += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
  }
  return path;
}

/**
 * Side-on pose for one moment.
 * The line leaves the stem tip and runs through every shot to the hook.
 * The surface is a cut across that continuous line.
 */
export function poseAt(input: PoseInput): AnimationPose {
  const { rig, scene, reducedMotion } = input;
  const plan = planFall(rig.shot, rig.depthMm, rig.pattern, fallContext(rig));
  const segments = segmentPlanFor(rig);
  const cockMs = cockMsFor(rig);
  const lead = leadShot(rig.shot, rig.pattern);
  const timing = cockTiming({
    depthMm: rig.depthMm,
    shot: rig.shot,
    pattern: rig.pattern,
    plan,
    cockMs,
    pxPerMm: scene.pxPerMm,
    bulkSettleMs: segments.bulkSettleMs,
  });
  const fallMs = reducedMotion ? segments.totalFallMs : Math.max(0, input.elapsedMs - LAID_MS);
  const bulkProgress = reducedMotion
    ? 1
    : lead
      ? shotSwingProgress(segments, lead.id, fallMs)
      : shotSwingProgress(segments, segments.shots[0]?.id ?? "", fallMs);
  const cock = cockPoseAt(input.elapsedMs, reducedMotion, timing, bulkProgress);

  const settledTop = scene.floatTop;
  const bodyCentreOffset = scene.float.bristleLength + scene.float.bodyLength * 0.45;
  // Lay the float so the stem tip rests on the surface. The trailing line then
  // leaves that tip along the water, instead of starting from a submerged tip.
  const laidTipDrop = scene.float.totalLength - bodyCentreOffset;
  const laidRadians = (-76 * Math.PI) / 180;
  const laidTop = scene.waterY - bodyCentreOffset - laidTipDrop * Math.cos(laidRadians);
  const afterTaut = cock.taut ? Math.max(0, input.elapsedMs - timing.tautMs) : 0;
  const snap = reducedMotion ? 1 : cock.taut ? uprightSnap(afterTaut) : 0;
  // While the line is slack the float only rises part way. The snap takes it to the settled mark.
  const slackRise = 0.42 * Math.min(1, Math.max(0, bulkProgress));
  const heightBlend = reducedMotion ? 1 : cock.taut ? slackRise + (1 - slackRise) * snap : cock.heightBlend;
  // Hold the dip until the float has reached its settled mark, then spring back.
  // Otherwise the rise and the rebound cancel, and the tug never shows below the waterline.
  const dip = reducedMotion
    ? 0
    : cock.taut
      ? timing.dipPx * (1 - snap) + cockSpringOffset(Math.max(0, afterTaut - SNAP_MS), timing.dipPx) * snap
      : 0;
  let floatTop = lerp(laidTop, settledTop, heightBlend) + dip;
  // Start the laid float left of the settled line so the stem and the trailing string both fit.
  const laidX = scene.lineX - scene.float.stemLength * 0.42;
  let floatX = lerp(laidX, scene.lineX, heightBlend);
  const hookFall = reducedMotion ? 1 : hookSwingProgress(segments, fallMs);
  // The float caption follows the bulk cock, not the slow hooklength.
  const phase: MotionPhase = cock.phase;
  let bob = 0;

  if (phase === "settled" && input.playing && !reducedMotion) {
    bob = idleBob(input.waterPhase, 1.4);
    floatTop += bob;
  }

  const rotationDeg = cock.rotationDeg;
  const pivot = { x: floatX, y: floatTop + bodyCentreOffset };
  const stemTop = rotate(
    { x: floatX, y: floatTop + scene.float.bristleLength + scene.float.bodyLength },
    pivot,
    rotationDeg,
  );
  const stemTip = rotate(
    { x: floatX, y: floatTop + scene.float.totalLength },
    pivot,
    rotationDeg,
  );

  const shots = orderedShot(rig.shot);
  const done = reducedMotion;
  const trailRoom = Math.max(40, scene.width - 16 - (stemTip.x + 12));
  const laidScale = Math.min(0.22, trailRoom / Math.max(rig.depthMm, 1));

  const shotPoses: ShotPose[] = shots.map((shot, index) => {
    const laidOnBed = shotPoint(scene, rig, shot.positionMm);
    const settled = {
      x: laidOnBed.x + (floatX - scene.lineX),
      y: laidOnBed.y + bob,
    };
    // Trail follows the real distance from the float, so spacing stays visible on the surface.
    const fromFloat = Math.max(0, rig.depthMm - shot.positionMm);
    const laid = {
      x: stemTip.x + 10 + fromFloat * laidScale,
      y: scene.waterY + 2,
    };
    const progress = done ? 1 : shotSwingProgress(segments, shot.id, fallMs);
    if (done || progress >= 0.98) return { id: shot.id, x: settled.x, y: settled.y };
    const seg = shotSegment(segments, shot.id);
    const straighten =
      shot.group === "olivette" || shot.group === "bulk" ? 0.72 : shot.group === "strung" ? 0.12 : 0.28;
    // Each shot swings on its own arc. Droppers and strung shot stay out longer than the bulk.
    const arc = pendulumPoint(laid, settled, progress);
    const bow = segmentCurveOffset(progress, straighten, segments.curve, index, shots.length) * 0.45;
    const strungBow =
      shot.group === "strung" && shots.length > 1
        ? Math.sin((index / (shots.length - 1)) * Math.PI) * segments.curve * (1 - progress)
        : 0;
    // A little extra sideways hold while this segment's angle is still open.
    const flare = seg ? remainingFlare(progress) : 0;
    return {
      id: shot.id,
      x: arc.x + bow + strungBow + flare * Math.max(0, laid.x - settled.x) * 0.08,
      y: arc.y,
    };
  });

  if (phase !== "laid" && !done) {
    for (let i = 1; i < shotPoses.length; i += 1) {
      const above = shotPoses[i - 1]!;
      const shot = shotPoses[i]!;
      const aboveItem = shots[i - 1]!;
      const item = shots[i]!;
      const settledGap = Math.max(
        7,
        shotY(scene, rig, item.positionMm) - shotY(scene, rig, aboveItem.positionMm),
      );
      const itemProgress = shotSwingProgress(segments, item.id, fallMs);
      // Early in the swing the string is still in the upper layer, so the gaps stay short.
      const opened = 0.16 + 0.84 * itemProgress;
      const gap = Math.max(4, settledGap * opened);
      if (shot.y < above.y + gap) shot.y = above.y + gap;
    }
  }

  // The tug takes the line down with the float, then the rebound lets it back up.
  if (!done && dip !== 0) {
    for (const shot of shotPoses) shot.y += dip * 0.28;
  }

  // Round the falling chain so neighbouring shot sit on one arc, not a hinge.
  const chainStillOpen = shotPoses.some((shot, index) => {
    const item = shots[index];
    return item ? shotSwingProgress(segments, item.id, fallMs) < 0.96 : false;
  });
  if (!done && chainStillOpen && shotPoses.length > 1) {
    const head = { x: stemTip.x + 6, y: Math.max(stemTip.y, scene.waterY + 2) };
    const tail = shotPoses[shotPoses.length - 1]!;
    const open = Math.max(
      0,
      ...shotPoses.map((shot, index) => {
        const item = shots[index];
        return item ? 1 - shotSwingProgress(segments, item.id, fallMs) : 0;
      }),
    );
    const chainBow = Math.min(26, 8 + open * 18);
    for (let pass = 0; pass < 2; pass += 1) {
      const xs = shotPoses.map((shot) => shot.x);
      for (let i = 0; i < shotPoses.length; i += 1) {
        const prev = xs[i - 1] ?? head.x;
        const next = xs[i + 1] ?? xs[i]! + 18;
        const t = shotPoses.length === 1 ? 1 : i / (shotPoses.length - 1);
        const onArc = arcPoint(head, tail, t, chainBow);
        // Blend neighbor smoothing with a single trail arc so droppers do not zig-zag.
        shotPoses[i]!.x = prev * 0.18 + xs[i]! * 0.34 + next * 0.18 + onArc.x * 0.3;
      }
    }
  }

  // While the stem is still swung out, the line leaves the tip toward the trail.
  // Shot do not cross back to the left of the tip until the float is upright.
  if (!done && Math.abs(rotationDeg) > 8) {
    for (const shot of shotPoses) shot.x = Math.max(shot.x, stemTip.x + 6);
  }

  // Once the stem tip is under the surface, the line leaves downward.
  // A slow shot near the float stays just below the tip rather than pulling the line back up the stem.
  if (!done && stemTip.y > scene.waterY + 2 && shotPoses[0] && shotPoses[0].y < stemTip.y + 5) {
    const lift = stemTip.y + 5 - shotPoses[0].y;
    for (const shot of shotPoses) shot.y += lift * 0.35;
    for (let i = 1; i < shotPoses.length; i += 1) {
      const above = shotPoses[i - 1]!;
      const shot = shotPoses[i]!;
      if (shot.y < above.y + 7) shot.y = above.y + 7;
    }
  }

  const hookSettled = { x: scene.hookX + (floatX - scene.lineX), y: scene.hookY + bob };
  const shotsLowToHigh = orderedShot(rig.shot);
  const lastShotItem = shotsLowToHigh[shotsLowToHigh.length - 1];
  const lastShot = shotPoses[shotPoses.length - 1];
  const origin: Point = lastShot
    ? { x: lastShot.x, y: lastShot.y }
    : { x: stemTip.x, y: Math.max(stemTip.y, scene.waterY + 2) };
  const freeMm = lastShotItem?.positionMm ?? Math.max(24, rig.depthMm);
  const joinMmFromOrigin = Math.max(0, freeMm - rig.hooklength.lengthMm);
  const joinFraction = freeMm > 1 ? Math.min(0.92, joinMmFromOrigin / freeMm) : 0;
  // Laid tip trails out from the lowest shot with a slight hang, so the free end
  // reads as monofilament leaving the shot, not a flat hinge on the surface.
  const tipLaid: Point = {
    x: origin.x + Math.max(40, freeMm * laidScale * 0.9),
    y: origin.y + Math.max(12, Math.min(34, freeMm * laidScale * 0.14)),
  };
  const trailLag = !segments.hasUnshottedHooklength
    ? 0
    : hookTrailLag(fallMs, segments.hookSettleMs, segments.bulkSettleMs);
  // Lag the angle progress only — never pull the tip back toward the shot (that kinked the line).
  const unfurlProgress = done || reducedMotion ? 1 : Math.max(0, hookFall - trailLag * 0.22);
  const unfurled = unfurlHooklength({
    origin,
    tipLaid,
    tipSettled: hookSettled,
    progress: unfurlProgress,
    joinFraction: segments.hasUnshottedHooklength ? Math.max(0.08, joinFraction) : 0.02,
    steps: segments.hasUnshottedHooklength ? 6 : 3,
  });
  let join: Point = { ...unfurled.join };
  let hook: Point = { ...unfurled.tip };
  // One control on the unfurl arc — a single quadratic, not a polyline of hinges.
  let freeControl: Point | null =
    done || hookFall >= 0.98
      ? null
      : arcPoint(origin, hook, 0.5, Math.max(1.2, unfurled.bowPx));
  if (!done && dip !== 0) {
    hook.y += dip * 0.18;
    join.y += dip * 0.18;
    if (freeControl) freeControl.y += dip * 0.18;
  }
  if (done || hookFall >= 0.98) {
    hook = { x: hookSettled.x, y: hookSettled.y };
    const joinPoint = shotPoint(scene, rig, rig.hooklength.lengthMm);
    join = {
      x: joinPoint.x + (floatX - scene.lineX),
      y: joinPoint.y + bob,
    };
    freeControl = null;
  }
  // A join on the bed stays level with the hook. Otherwise keep it above the hook eye.
  if (scene.overDepthMm <= 1e-6 && join.y > hook.y - 8) join.y = hook.y - 8;

  const bristleTip = rotate({ x: floatX, y: floatTop }, pivot, rotationDeg);
  let shift = 0;
  const leftMost = Math.min(bristleTip.x - scene.float.bristleWidth - 4, stemTip.x, floatX);
  if (leftMost < 16) shift += 16 - leftMost;
  if (shift !== 0) {
    floatX += shift;
    stemTip.x += shift;
    stemTop.x += shift;
    pivot.x += shift;
    origin.x += shift;
    join.x += shift;
    hook.x += shift;
    if (freeControl) freeControl.x += shift;
  }

  const right = scene.width - 12;
  const trail = [...shotPoses, join, hook];
  if (freeControl) trail.push(freeControl);
  // Once everything has settled onto the vertical, leave the x positions alone.
  if (!(done || hookFall >= 0.98)) {
    const trailMax = Math.max(...trail.map((point) => point.x), stemTip.x);
    if (trailMax > right) {
      const trailMin = stemTip.x + 4;
      const span = Math.max(1, trailMax - trailMin);
      const fit = Math.max(8, right - trailMin);
      for (const point of trail) {
        point.x = trailMin + ((point.x - trailMin) / span) * fit;
      }
    }
  }

  // Every pattern curves. A strung string bows more while it falls; a settled line keeps a gentle sag.
  const lineCurve = true;
  const wave = reducedMotion || !input.playing ? 0 : 1.5;
  // The line runs along the stem, then leaves the stem tip. One stroke, so the stem
  // does not read as a second line beside the fishing line.
  const lineSettled = done || (hookFall >= 0.98 && dip === 0);
  const useFreeCurve = Boolean(freeControl) && !lineSettled;
  let lineKnots: Point[] = useFreeCurve
    ? [stemTop, stemTip, ...shotPoses]
    : [stemTop, stemTip, ...shotPoses, join, hook];
  // Settled over depth: the hang meets the bed, then the extra line lies along it to the hook.
  if (lineSettled && scene.overDepthMm > 1e-6) {
    const contact = { x: floatX, y: scene.bedY + bob };
    const laid: Point[] = [];
    let reachedBed = false;
    for (const point of [...shotPoses, join, hook]) {
      if (!reachedBed && point.x > contact.x + 1.2) {
        laid.push(contact);
        reachedBed = true;
      }
      laid.push(point);
    }
    if (!reachedBed) laid.push(contact);
    lineKnots = [stemTop, stemTip, ...laid];
  }
  let linePath = lineThrough(
    lineKnots,
    scene.waterY,
    input.waterPhase,
    wave,
    {
      settled: lineSettled,
      fall: Math.min(1, Math.max(bulkProgress, hookFall * 0.55)),
      lineMm: (rig.mainline.diameterMm + rig.hooklength.line.diameterMm) / 2,
      hooklengthMm: rig.hooklength.lengthMm,
    },
    scene.width - 8,
    Number.POSITIVE_INFINITY,
    scene.overDepthMm > 1e-6 ? scene.bedY : Number.POSITIVE_INFINITY,
  );
  if (useFreeCurve && freeControl) {
    linePath += ` Q ${freeControl.x.toFixed(2)} ${freeControl.y.toFixed(2)} ${hook.x.toFixed(2)} ${hook.y.toFixed(2)}`;
  }

  return {
    phase,
    floatTop,
    floatX,
    rotationDeg,
    pivotX: pivot.x,
    pivotY: pivot.y,
    stemTop,
    stemTip,
    shots: shotPoses,
    join,
    hook,
    linePath,
    lineCurve,
    labelsVisible: hookFall > 0.92 && Math.abs(rotationDeg) < 4,
    tipUnder: floatTop >= scene.waterY - 0.4,
    captionPhase: phase,
    cockMs,
  };
}

function remainingFlare(progress: number): number {
  return Math.max(0, 1 - progress);
}

export function floatTransform(pose: AnimationPose): string {
  return `translate(${pose.floatX.toFixed(2)} ${pose.floatTop.toFixed(2)}) rotate(${pose.rotationDeg.toFixed(2)} 0 ${(pose.pivotY - pose.floatTop).toFixed(2)})`;
}
