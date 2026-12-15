export interface HooklengthPoint {
  x: number;
  y: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Ease that keeps early frames mostly laid-out, then finishes the hang.
 * Matches the slow hooklength window from the segment plan.
 */
export function unfurlAmount(progress: number): number {
  const t = clamp01(progress);
  return t * t * (3 - 2 * t);
}

/**
 * Angle from vertical for the free end, radians.
 * progress 0 ≈ 75° (trailing out); progress 1 ≈ 0 (hanging down).
 */
export function unfurlAngleRad(progress: number): number {
  const open = 1 - unfurlAmount(progress);
  return open * ((75 * Math.PI) / 180);
}

/**
 * Residual belly on the free hooklength, in drawing pixels.
 * Strong while angled, decays to a gentle settled sag.
 */
export function unfurlBowPx(progress: number, spanPx: number, dropPx = 0): number {
  const open = 1 - unfurlAmount(progress);
  const span = Math.max(24, spanPx);
  const raw = Math.min(16, Math.max(1.0, span * 0.1)) * (0.14 + 0.86 * open * open);
  const drop = Math.max(0, dropPx);
  return Math.min(raw, Math.max(1.0, drop * 0.4 + span * 0.025));
}

/**
 * Point at fraction t along a circular-ish arc from origin to tip.
 * The arc bows toward +x (trail side) without lifting above the chord ends.
 */
export function arcPoint(
  origin: HooklengthPoint,
  tip: HooklengthPoint,
  t: number,
  bowPx: number,
): HooklengthPoint {
  const tt = clamp01(t);
  const dx = tip.x - origin.x;
  const dy = tip.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-3) return { x: origin.x, y: origin.y };
  let px = -dy / length;
  let py = dx / length;
  if (px < 0) {
    px = -px;
    py = -py;
  }
  if (dy >= 0 && py < 0) {
    px = -px;
    py = -py;
  }
  const belly = bowPx * 4 * tt * (1 - tt);
  return {
    x: origin.x + dx * tt + px * belly,
    y: origin.y + dy * tt + py * belly,
  };
}

export interface UnfurlInput {
  origin: HooklengthPoint;
  /** Laid tip used only for the starting length / outward reach. */
  tipLaid: HooklengthPoint;
  tipSettled: HooklengthPoint;
  /** 0..1 settle progress for the free hooklength. */
  progress: number;
  joinFraction: number;
  steps?: number;
}

export interface UnfurlResult {
  tip: HooklengthPoint;
  join: HooklengthPoint;
  mid: HooklengthPoint[];
  bowPx: number;
}

/**
 * Free hooklength from the lowest shot (or stem) to the hook.
 *
 * Tip swings on a rotating arc: starts about 75° from vertical (trailing out
 * and down), ends at tipSettled. Midpoints share that arc with a decaying bow.
 * Join always lies on the same arc — never an independent pendulum hinge.
 */
export function unfurlHooklength(input: UnfurlInput): UnfurlResult {
  const amount = unfurlAmount(input.progress);
  const angle = unfurlAngleRad(input.progress);
  const laidLen = Math.hypot(input.tipLaid.x - input.origin.x, input.tipLaid.y - input.origin.y);
  const settledLen = Math.hypot(input.tipSettled.x - input.origin.x, input.tipSettled.y - input.origin.y);
  const length = Math.max(24, lerp(Math.max(laidLen, 48), Math.max(settledLen, 24), amount));

  // Rotating arc in screen space (y down): 0 = straight down, +angle = trail to +x.
  let tip: HooklengthPoint = {
    x: input.origin.x + Math.sin(angle) * length,
    y: input.origin.y + Math.cos(angle) * length,
  };
  // Blend the late swing onto the true settled tip so the end lands exactly.
  tip = {
    x: lerp(tip.x, input.tipSettled.x, amount * amount),
    y: lerp(tip.y, input.tipSettled.y, amount * amount),
  };
  tip.y = Math.max(tip.y, input.origin.y + 8);
  tip.x = Math.max(tip.x, input.origin.x + 2);

  const spanPx = Math.hypot(tip.x - input.origin.x, tip.y - input.origin.y);
  const dropPx = Math.max(0, tip.y - input.origin.y);
  const bowPx = unfurlBowPx(input.progress, spanPx, dropPx);
  const steps = Math.max(3, input.steps ?? 5);
  const mid: HooklengthPoint[] = [];
  for (let i = 1; i < steps; i += 1) {
    mid.push(arcPoint(input.origin, tip, i / steps, bowPx));
  }
  let prevY = input.origin.y;
  for (let i = 0; i < mid.length; i += 1) {
    const room = tip.y - 0.5 * (mid.length - i);
    mid[i]!.y = Math.min(room, Math.max(mid[i]!.y, prevY + 0.35));
    prevY = mid[i]!.y;
  }
  tip.y = Math.max(tip.y, prevY + 0.5);

  const joinT = clamp01(input.joinFraction);
  let join = joinT <= 0.02 ? { ...input.origin } : arcPoint(input.origin, tip, joinT, bowPx);
  const minJoinY = input.origin.y + 0.5;
  const maxJoinY = Math.max(minJoinY, tip.y - 6);
  join.y = Math.min(maxJoinY, Math.max(minJoinY, join.y));
  join.x = Math.min(Math.max(join.x, Math.min(input.origin.x, tip.x)), Math.max(input.origin.x, tip.x) + bowPx);

  return { tip, join, mid, bowPx };
}

/**
 * Turning angle between consecutive edges, radians in (-π, π].
 * A kink shows up as a large absolute turn.
 */
export function turnAngle(a: HooklengthPoint, b: HooklengthPoint, c: HooklengthPoint): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const ang = Math.atan2(bcy, bcx) - Math.atan2(aby, abx);
  if (ang > Math.PI) return ang - Math.PI * 2;
  if (ang < -Math.PI) return ang + Math.PI * 2;
  return ang;
}

/** True when every consecutive triple turns by less than maxTurnRad. */
export function turnsBounded(points: readonly HooklengthPoint[], maxTurnRad: number): boolean {
  for (let i = 0; i < points.length - 2; i += 1) {
    if (Math.abs(turnAngle(points[i]!, points[i + 1]!, points[i + 2]!)) > maxTurnRad) return false;
  }
  return true;
}

/**
 * No vertical direction reversal: y should be non-decreasing along the free end
 * once the tip is below the origin (the usual settle case).
 */
export function yMonotonicDown(points: readonly HooklengthPoint[]): boolean {
  for (let i = 1; i < points.length; i += 1) {
    if (points[i]!.y + 0.05 < points[i - 1]!.y) return false;
  }
  return true;
}

/**
 * Chord bow of midpoints, as a fraction of chord length.
 * Used to assert curvature stays gentle.
 */
export function relativeBow(points: readonly HooklengthPoint[]): number {
  if (points.length < 3) return 0;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  if (chord < 1e-3) return 0;
  let best = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const area2 = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx);
    best = Math.max(best, area2 / chord);
  }
  return best / chord;
}
