import type { PatternName, ShotGroup, ShotItem } from "../../engine/index.js";
import { clamp01, easeInOut } from "./motion.js";

/**
 * How one shot falls.
 * lag is the share of the cock spent before this shot starts down.
 * rate above 1 reaches the settled depth sooner.
 * straighten is how quickly the shot swings onto the vertical line.
 * A low straighten keeps a sideways bow, so the line stays curved.
 */
export interface ShotMotion {
  id: string;
  lag: number;
  rate: number;
  straighten: number;
}

export interface FallPlan {
  /** Multiplies the depth-band cocking time. Strung and high locking shot take longer. */
  durationScale: number;
  /** Sideways bow of the falling line, in drawing units, before it straightens. */
  curve: number;
  /** Extra delay before the hook leaves the surface, as a share of the cock. */
  hookLag: number;
  shots: ShotMotion[];
}

/** Rig figures the fall uses besides the shot themselves. */
export interface FallContext {
  capacityG: number;
  allowanceG: number;
  mainlineMm: number;
  hooklengthMm: number;
  hooklengthLineMm: number;
}

const DEFAULT_CONTEXT: FallContext = {
  capacityG: 0.4,
  allowanceG: 0.02,
  mainlineMm: 0.16,
  hooklengthMm: 101.6,
  hooklengthLineMm: 0.14,
};

function ordered(shot: readonly ShotItem[]): ShotItem[] {
  return [...shot].sort((a, b) => b.positionMm - a.positionMm || a.id.localeCompare(b.id));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Relative sink speed from the shot's own mass, in grams.
 * Lead is dense, so a heavier shot falls faster. The exponent is opened up
 * from a pure sphere so the difference is visible on a phone drawing.
 * An olivette is one streamlined mass. Strung shot are small and even, so they pay out slowly.
 */
export function sinkSpeed(weightG: number, group: ShotGroup, lineMm: number): number {
  const mass = Math.max(0.008, weightG);
  const fromMass = (mass / 0.06) ** 0.36;
  const shape = group === "olivette" ? 1.28 : group === "strung" ? 0.68 : group === "dropper" ? 0.84 : group === "locking" ? 0.9 : 1;
  const drag = 1 + Math.max(0, lineMm - 0.12) * 1.7 + Math.max(0, lineMm - 0.16) * 0.4;
  return clamp(((0.5 + 0.55 * fromMass) * shape) / drag, 0.3, 2.6);
}

function contextOf(context?: Partial<FallContext>): FallContext {
  return { ...DEFAULT_CONTEXT, ...context };
}

/**
 * Turn the shot on the current rig into a fall.
 * Positions are measured up from the hook, so a large position sits nearer the float.
 * Mass, float capacity, line diameter, hooklength and depth all change the plan.
 */
export function planFall(
  shot: readonly ShotItem[],
  depthMm: number,
  pattern: PatternName = "edited",
  context?: Partial<FallContext>,
): FallPlan {
  const rig = contextOf(context);
  const depth = Math.max(depthMm, 1);
  const items = ordered(shot);
  const totalWeight = items.reduce((sum, item) => sum + Math.max(0, item.weightG), 0) || 1;
  const olivette = items.find((item) => item.group === "olivette");
  const bulk = items.filter((item) => item.group === "bulk");
  const lead = olivette ?? bulk[0] ?? items[0];
  const leadHeight = lead ? lead.positionMm / depth : 0;
  const highest = items[0];
  const lowest = items[items.length - 1];
  const spread = highest && lowest ? (highest.positionMm - lowest.positionMm) / depth : 0;
  const strung = pattern === "strung" || items.every((item) => item.group === "strung");
  const highLocking = items.some((item) => item.group === "locking" && item.positionMm / depth >= 0.55);
  const lineMm = (rig.mainlineMm + rig.hooklengthLineMm) / 2;

  const motions: ShotMotion[] = items.map((item, index) => {
    const height = item.positionMm / depth;
    const share = Math.max(0, item.weightG) / totalWeight;
    const belowLead = lead ? lead.positionMm - item.positionMm : 0;
    const speed = sinkSpeed(item.weightG, item.group, lineMm);
    let lag = 0.04;
    let rate = 1;
    let straighten = 0.45;

    if (item.group === "bulk") {
      // A bulk drops first and pulls the line. Lower on the line, it drops faster.
      lag = 0.02;
      rate = 1.28 + (1 - height) * 0.35 + share * 0.2;
      straighten = 0.7;
    } else if (item.group === "olivette") {
      lag = 0.01;
      rate = 1.22;
      straighten = 0.98;
    } else if (item.group === "locking") {
      const besideOlivette = olivette ? Math.abs(item.positionMm - olivette.positionMm) <= 24 : false;
      if (besideOlivette) {
        lag = 0.02;
        rate = 1.18;
        straighten = 0.96;
      } else if (height >= 0.55) {
        // Locking shot near the float stay up and fall slowly.
        lag = 0.34;
        rate = 0.55;
        straighten = 0.35;
      } else {
        lag = 0.16;
        rate = 0.8;
        straighten = 0.5;
      }
    } else if (item.group === "dropper") {
      // Droppers trail the bulk. The further below the lead, the later they arrive.
      lag = 0.16 + clamp(belowLead / depth, 0, 1) * 0.28 + index * 0.03;
      rate = 0.78;
      straighten = 0.22;
    } else if (item.group === "strung" || strung) {
      // Even, slow pay-out. Lower shot follow, so the line keeps a curve.
      lag = 0.08 + (1 - height) * 0.2 + index * 0.015;
      rate = 0.62;
      straighten = 0.1;
    } else {
      lag = 0.06 + (1 - height) * 0.16;
      rate = 0.9 + share * 0.3;
      straighten = 0.32;
    }

    // Mass, not only the group, sets how soon this shot is down.
    lag = clamp(lag - share * 0.05 + Math.max(0, 1.05 - speed) * 0.1, 0, 0.62);
    rate = clamp(rate * (0.7 + 0.3 * speed) + share * 0.08, 0.4, 1.9);
    straighten = clamp(straighten * (0.75 + 0.2 * Math.min(speed, 1.4)), 0.08, 0.99);
    if (item.group === "locking" && olivette && Math.abs(item.positionMm - olivette.positionMm) <= 24) {
      lag = 0.01;
      straighten = 0.96;
    }
    return { id: item.id, lag, rate, straighten };
  });

  if (olivette) {
    const oliveMotion = motions.find((motion) => motion.id === olivette.id);
    if (oliveMotion) {
      for (const item of items) {
        if (item.group !== "locking" || Math.abs(item.positionMm - olivette.positionMm) > 24) continue;
        const motion = motions.find((entry) => entry.id === item.id);
        if (!motion) continue;
        motion.lag = 0.01;
        motion.rate = oliveMotion.rate;
        motion.straighten = 0.96;
      }
    }
  }

  let durationScale = 1;
  let curve = 12;
  let hookLag = 0.18;
  if (strung) {
    durationScale = 1.32;
    curve = 24 + spread * 16;
    hookLag = 0.3;
  } else if (olivette && !highLocking) {
    durationScale = 0.88;
    curve = 8;
    hookLag = 0.22;
  } else if (highLocking) {
    durationScale = 1.22;
    curve = 16;
    hookLag = 0.48;
  } else if (bulk.length > 0 && leadHeight <= 0.32) {
    // Bulk low and fast. The line hangs above it while the bait catches up.
    durationScale = 0.8;
    curve = 11;
    hookLag = 0.26;
  } else if (bulk.length > 0) {
    durationScale = 0.94;
    curve = 14;
    hookLag = 0.2;
  }

  if (pattern === "bulk-only") {
    durationScale = Math.min(durationScale, 0.86);
    hookLag = Math.max(hookLag, 0.24);
  }

  // Cocking finishes when the slowest significant weight has had time to settle.
  const significant = items.filter((item) => item.weightG >= 0.015);
  const timed = significant.length > 0 ? significant : items;
  const slowest = timed.reduce((slow, item) => Math.min(slow, sinkSpeed(item.weightG, item.group, lineMm)), 2.6);
  durationScale *= clamp(1.08 / Math.max(slowest, 0.35), 0.72, 1.7);

  const loadG = totalWeight + rig.allowanceG;
  if (loadG < rig.capacityG - 0.04) durationScale *= 1.1;
  if (loadG > rig.capacityG + 0.02) durationScale *= 0.92;

  const hookInches = rig.hooklengthMm / 25.4;
  durationScale *= 1 + Math.max(0, hookInches - 4) * 0.03;
  hookLag = clamp(hookLag + Math.max(0, hookInches - 4) * 0.02, 0, 0.62);

  // Deeper water keeps the same band time, then stretches it a little further.
  durationScale *= 1 + Math.max(0, depth - 900) / 9000;
  durationScale = clamp(durationScale, 0.62, 2.1);

  return { durationScale, curve, hookLag, shots: motions };
}

export function motionFor(plan: FallPlan, id: string): ShotMotion {
  return plan.shots.find((shot) => shot.id === id) ?? { id, lag: 0.1, rate: 1, straighten: 0.4 };
}

/** 0 at the laid pose, 1 when this shot has reached its settled depth. */
export function shotProgress(global: number, motion: ShotMotion): number {
  const span = Math.max(0.18, 1 - motion.lag);
  const local = clamp01((global - motion.lag) / span);
  const eased = easeInOut(local);
  if (motion.rate >= 1) return clamp01(eased ** (1 / motion.rate));
  return clamp01(eased ** (1 / motion.rate) * (0.35 + 0.65 * eased));
}

/** Share of the cock at which this shot is essentially down. */
export function settleShare(motion: ShotMotion): number {
  for (let step = 0; step <= 200; step += 1) {
    const global = step / 200;
    if (shotProgress(global, motion) >= 0.98) return global;
  }
  return 1;
}

export function hookProgress(global: number, hookLag: number): number {
  const span = Math.max(0.2, 1 - hookLag);
  return easeInOut(clamp01((global - hookLag) / span));
}

/** Sideways offset that fades as the shot straightens. Sign follows the laid trail. */
export function curveOffset(global: number, motion: ShotMotion, curve: number, index: number, count: number): number {
  const progress = shotProgress(global, motion);
  const bow = Math.sin(Math.PI * clamp01(progress)) * (1 - motion.straighten);
  const along = count <= 1 ? 0.5 : index / (count - 1);
  return curve * bow * (0.35 + along);
}

export function groupLead(group: ShotGroup): boolean {
  return group === "bulk" || group === "olivette";
}
