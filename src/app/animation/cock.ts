import type { PatternName, ShotItem } from "../../engine/index.js";
import { clamp01, easeInOut, LAID_MS, LAID_ROTATION_DEG } from "./motion.js";
import { settleShare, type FallPlan, type ShotMotion } from "./fall.js";
import { createSpring, springSettled, stepSpring, type Spring } from "./spring.js";

/** Degrees the float keeps while the line is still slack. 0 is upright. */
export const SLACK_TILT_MIN = 30;
export const SLACK_TILT_MAX = 45;

/** Snap from the slack tilt to upright, once the line pulls taut. */
export const SNAP_MS = 170;

/** Damped rebound after the cocking dip. Suggested values, kept after tuning. */
export const COCK_STIFFNESS = 220;
export const COCK_DAMPING = 14;

/** Drawing scale the 4–8 px dip was judged against. */
export const DIP_REFERENCE_PX_PER_MM = 0.22;

const SPRING_DT = 1 / 60;
const TAUT_PROGRESS = 0.97;

export interface LeadShot {
  id: string;
  positionMm: number;
  weightG: number;
}

export interface CockTiming {
  /** Wall time from the start of the replay until the lead weight is down. */
  tautMs: number;
  /** Milliseconds after taut when the spring has come back to the settled height. */
  reboundMs: number;
  reach: number;
  dipPx: number;
  cockMs: number;
}

/**
 * The weight that takes the line down.
 * A bulk or an olivette leads. On a strung string the lowest shot is the one
 * that has to arrive before the line can pull straight.
 */
export function leadShot(shot: readonly ShotItem[], pattern: PatternName = "edited"): LeadShot | null {
  if (shot.length === 0) return null;
  const olivette = shot.find((item) => item.group === "olivette");
  if (olivette) return pick(olivette);
  const bulk = shot.filter((item) => item.group === "bulk");
  if (bulk.length > 0) {
    const lowest = bulk.reduce((best, item) => (item.positionMm < best.positionMm ? item : best));
    return pick(lowest);
  }
  if (pattern === "strung" || shot.every((item) => item.group === "strung")) {
    const lowest = shot.reduce((best, item) => (item.positionMm < best.positionMm ? item : best));
    return pick(lowest);
  }
  const heaviest = shot.reduce((best, item) => (item.weightG > best.weightG ? item : best));
  return pick(heaviest);
}

function pick(item: ShotItem): LeadShot {
  return { id: item.id, positionMm: item.positionMm, weightG: item.weightG };
}

/**
 * 0 when the lead weight sits on the float, 1 when it sits on the hook.
 * Positions are millimetres up from the hook.
 */
export function bulkReach(depthMm: number, bulkPositionMm: number): number {
  const depth = Math.max(depthMm, 1);
  return clamp01((depth - bulkPositionMm) / depth);
}

/**
 * A weight close to the float has a short line to pull taut.
 * A weight pushed toward the hooklength takes longer.
 */
export function cockDelayScale(reach: number): number {
  // Strong enough that a bulk near the float still cocks sooner even though
  // the fall plan gives a high bulk a longer sink.
  return 0.28 + clamp01(reach) * 1.35;
}

export function lineTaut(bulkProgress: number): boolean {
  return bulkProgress >= TAUT_PROGRESS;
}

/**
 * Held tilt while the line is slack. About 45 degrees early, easing toward
 * 30 degrees as the lead weight nears the bottom of its swing.
 */
export function slackTiltDeg(bulkProgress: number): number {
  const t = clamp01(bulkProgress);
  return -(SLACK_TILT_MAX - (SLACK_TILT_MAX - SLACK_TILT_MIN) * t);
}

/** 0 at the moment of tension, 1 when the float has snapped upright. */
export function uprightSnap(msAfterTaut: number): number {
  return easeInOut(clamp01(msAfterTaut / SNAP_MS));
}

/**
 * Dip below the settled waterline, in drawing pixels.
 * Scaled with the drawing, and a little larger when the lead weight sits low.
 */
export function dipPx(pxPerMm: number, reach: number): number {
  const scale = Math.min(1.35, Math.max(0.72, pxPerMm / DIP_REFERENCE_PX_PER_MM));
  const base = 4 + clamp01(reach) * 4;
  return base * scale;
}

/** How far the float sits below its settled top. Positive is lower on the drawing. */
export function cockSpringOffset(msAfterTaut: number, dip: number): number {
  if (dip <= 0 || msAfterTaut <= 0) return Math.max(0, dip);
  let spring: Spring = createSpring(dip);
  const steps = Math.max(0, Math.round(msAfterTaut / (SPRING_DT * 1000)));
  for (let i = 0; i < steps; i += 1) {
    spring = stepSpring(spring, 0, SPRING_DT, COCK_STIFFNESS, COCK_DAMPING);
  }
  if (Math.abs(spring.value) < 0.05 && Math.abs(spring.velocity) < 0.8) return 0;
  return spring.value;
}

export function reboundMs(dip: number): number {
  if (dip <= 0) return 0;
  let spring: Spring = createSpring(dip);
  for (let step = 1; step <= 180; step += 1) {
    spring = stepSpring(spring, 0, SPRING_DT, COCK_STIFFNESS, COCK_DAMPING);
    if (Math.abs(spring.value) < 0.05 && Math.abs(spring.velocity) < 0.8) return Math.ceil(step * SPRING_DT * 1000);
  }
  return 1600;
}

/**
 * Progress along a pendulum released from the surface.
 * Slow to leave the surface, then the weight swings through the arc.
 */
export function pendulumTravel(progress: number): number {
  // The shot's own fall already eases. The arc uses that progress directly
  // so the swing is visible through the cock, not only at the end.
  return clamp01(progress);
}

export interface PendulumPoint {
  x: number;
  y: number;
}

/**
 * Point on the arc from a laid position on the surface to the settled depth.
 * At the start the shot is still on the surface. Halfway down it is still
 * out to the side. At the end it is under the float.
 */
export function pendulumPoint(laid: PendulumPoint, settled: PendulumPoint, progress: number): PendulumPoint {
  const travel = pendulumTravel(progress);
  const theta = (1 - travel) * (Math.PI / 2);
  const across = Math.sin(theta);
  const down = Math.cos(theta);
  return {
    x: settled.x + (laid.x - settled.x) * across,
    y: laid.y + (settled.y - laid.y) * down,
  };
}

export function leadSettleShare(plan: FallPlan, lead: LeadShot | null): number {
  if (!lead) return 0.86;
  const motion: ShotMotion | undefined = plan.shots.find((shot) => shot.id === lead.id);
  if (!motion) return 0.86;
  return settleShare(motion);
}

export function cockTiming(input: {
  depthMm: number;
  shot: readonly ShotItem[];
  pattern: PatternName;
  plan: FallPlan;
  cockMs: number;
  pxPerMm: number;
  /**
   * Absolute fall time to the lead weight's settle, when the segment plan
   * already computed it. Prefer this over a share of cockMs so the float
   * still cocks when the bulk arrives, even if the hooklength keeps falling.
   */
  bulkSettleMs?: number;
}): CockTiming {
  const lead = leadShot(input.shot, input.pattern);
  const reach = lead ? bulkReach(input.depthMm, lead.positionMm) : 0.45;
  const dip = lead ? dipPx(input.pxPerMm, reach) : dipPx(input.pxPerMm, 0.35);
  const fallToTaut =
    input.bulkSettleMs !== undefined
      ? Math.max(720, input.bulkSettleMs * 0.97)
      : input.cockMs * Math.min(0.96, Math.max(0.42, leadSettleShare(input.plan, lead)));
  const tautMs = LAID_MS + fallToTaut;
  return {
    tautMs,
    reboundMs: reboundMs(dip),
    reach,
    dipPx: dip,
    cockMs: input.cockMs,
  };
}

export interface CockPose {
  phase: "laid" | "cocking" | "settling" | "settled";
  rotationDeg: number;
  /** 0 at the laid height, 1 at the settled height, before the dip. */
  heightBlend: number;
  /** Pixels below the settled top. */
  dip: number;
  taut: boolean;
  bulkProgress: number;
}

export function cockPoseAt(
  elapsedMs: number,
  reducedMotion: boolean,
  timing: CockTiming,
  bulkProgress: number,
): CockPose {
  if (reducedMotion) {
    return { phase: "settled", rotationDeg: 0, heightBlend: 1, dip: 0, taut: true, bulkProgress: 1 };
  }
  if (elapsedMs < LAID_MS) {
    return {
      phase: "laid",
      rotationDeg: LAID_ROTATION_DEG,
      heightBlend: 0,
      dip: 0,
      taut: false,
      bulkProgress: 0,
    };
  }
  const taut = lineTaut(bulkProgress) || elapsedMs >= timing.tautMs;
  if (!taut) {
    const intoSlack = easeInOut(clamp01((elapsedMs - LAID_MS) / Math.max(280, timing.cockMs * 0.16)));
    const held = slackTiltDeg(bulkProgress);
    return {
      phase: "cocking",
      rotationDeg: LAID_ROTATION_DEG + (held - LAID_ROTATION_DEG) * intoSlack,
      // Rise only part way while the line is slack, so the float is not yet sitting on its settled mark.
      heightBlend: 0.42 * easeInOut(clamp01(bulkProgress)),
      dip: 0,
      taut: false,
      bulkProgress,
    };
  }
  const after = Math.max(0, elapsedMs - timing.tautMs);
  const snap = uprightSnap(after);
  const held = slackTiltDeg(1);
  const dip = after >= timing.reboundMs + SNAP_MS ? 0 : cockSpringOffset(Math.max(0, after - SNAP_MS), timing.dipPx);
  const rebounding = after < timing.reboundMs + SNAP_MS;
  return {
    phase: rebounding ? "settling" : "settled",
    rotationDeg: snap >= 1 ? 0 : held * (1 - snap),
    heightBlend: 1,
    dip,
    taut: true,
    bulkProgress: Math.max(bulkProgress, TAUT_PROGRESS),
  };
}
