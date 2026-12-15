import type { PatternName, ShotGroup, ShotItem } from "../../engine/index.js";
import { leadShot } from "./cock.js";
import { clamp01, easeInOut } from "./motion.js";

/**
 * Per-segment fall through water.
 * Terminal speed scales with sqrt(mass / drag area). A heavy bulk reaches
 * its depth first and cocks the float. Droppers and the unshotted hooklength
 * keep swinging after that, so the line does not go vertical as one piece.
 */

/** Progress is treated as settled once it reaches this share. */
export const SETTLED_PROGRESS = 0.98;

/** Soft floor for mass so a bare hooklength still has a finite speed. */
const MIN_MASS_G = 0.004;

/** Approximate hook mass used only for the free hooklength's sink. */
export const HOOK_MASS_G = 0.035;

/**
 * Converts sqrt(m/A) into millimetres per millisecond.
 * Tuned so a typical bulk cluster over a deck-depth swing settles near one second.
 */
export const TERMINAL_SPEED_SCALE = 6.05;

/** Extra drag multiplier by group. Droppers and strung shot present more area for their mass. */
function groupDrag(group: ShotGroup): number {
  if (group === "olivette") return 0.72;
  if (group === "bulk") return 0.9;
  if (group === "locking") return 1.05;
  if (group === "dropper") return 1.55;
  if (group === "strung") return 1.65;
  return 1.1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ordered(shot: readonly ShotItem[]): ShotItem[] {
  return [...shot].sort((a, b) => b.positionMm - a.positionMm || a.id.localeCompare(b.id));
}

/** Projected drag area for one shot, in mm². Heavier shot are larger. */
export function shotDragArea(weightG: number, group: ShotGroup): number {
  const diameter = clamp(1.4 + Math.sqrt(Math.max(0.008, weightG)) * 4.2, 1.6, 7.5);
  const sphere = Math.PI * (diameter / 2) ** 2;
  return sphere * groupDrag(group);
}

/** Projected drag area for a length of line, in mm². */
export function lineDragArea(lengthMm: number, diameterMm: number): number {
  return Math.max(8, lengthMm) * Math.max(0.08, diameterMm) * 1.15;
}

/**
 * Terminal speed in mm per millisecond.
 * v ∝ sqrt(m / A). A bare hooklength is slow; a bulk cluster is fast.
 */
export function terminalVelocity(massG: number, dragArea: number): number {
  const mass = Math.max(MIN_MASS_G, massG);
  const area = Math.max(2, dragArea);
  return TERMINAL_SPEED_SCALE * Math.sqrt(mass / area);
}

/**
 * Angular damping rate from the mass hanging below a segment.
 * Heavier load damps faster. Target band: about 3.5 above a bulk, 0.7–0.9 on a free hooklength.
 */
export function angularDampingK(massBelowG: number, dragArea: number): number {
  const mass = Math.max(MIN_MASS_G, massBelowG);
  const area = Math.max(2, dragArea);
  // Heavier mass and smaller area → larger k. Calibrated to the requested bands.
  const ratio = Math.sqrt(mass / area);
  // Light mass on a large area stays soft. Heavy mass on a small area snaps.
  if (ratio < 0.045) return clamp(0.55 + ratio * 8.5, 0.65, 0.95);
  return clamp(0.9 + ratio * 16.5, 1.0, 4.2);
}

/** k such that 1 - exp(-k t) reaches the settled share at settleMs. */
export function dampingKForSettle(settleMs: number): number {
  const seconds = Math.max(0.12, settleMs / 1000);
  return -Math.log(1 - SETTLED_PROGRESS) / seconds;
}

/**
 * Depth progress for one segment at wall time after the laid hold.
 * Uses the exponential approach that matches the angular damping model.
 */
export function segmentProgress(fallMs: number, settleMs: number): number {
  if (fallMs <= 0) return 0;
  if (settleMs <= 0) return 1;
  const k = dampingKForSettle(settleMs);
  return clamp01(1 - Math.exp((-k * fallMs) / 1000));
}

/** Angle share remaining: 1 at release, near 0 when vertical. */
export function remainingAngle(fallMs: number, k: number): number {
  if (fallMs <= 0) return 1;
  return Math.exp((-Math.max(0.05, k) * fallMs) / 1000);
}

/**
 * Progress that drives the pendulum arc.
 * Blends the depth settle with the angular damping so a slow segment
 * stays out to the side while a fast bulk has already gone vertical.
 */
export function swingProgress(fallMs: number, settleMs: number, k: number): number {
  if (fallMs >= settleMs) return 1;
  const depth = segmentProgress(fallMs, settleMs);
  const angle = 1 - remainingAngle(fallMs, k);
  return clamp01(depth * 0.62 + angle * 0.38);
}

/**
 * How far the hook trails the leader, as a share of the remaining travel.
 * 0 means locked to the target. Higher means more monofilament lag.
 */
export function hookTrailLag(fallMs: number, hookSettleMs: number, bulkSettleMs: number): number {
  if (hookSettleMs <= bulkSettleMs + 40) return 0.06;
  const afterBulk = Math.max(0, fallMs - bulkSettleMs * 0.85);
  const window = Math.max(200, hookSettleMs - bulkSettleMs * 0.85);
  // Strongest lag just after the bulk stops, then eases as the hooklength flutters home.
  const envelope = Math.sin(Math.PI * clamp01(afterBulk / window));
  return 0.2 + 0.48 * envelope;
}

export interface LagPoint {
  x: number;
  y: number;
}

/**
 * Soft lag behind a leader point.
 * The target is the geometric pendulum pose. The returned point trails it
 * so the unshotted hooklength looks like line gliding through water.
 */
export function lagBehind(leader: LagPoint, target: LagPoint, lag: number): LagPoint {
  const t = clamp01(1 - lag);
  return {
    x: leader.x + (target.x - leader.x) * t,
    y: leader.y + (target.y - leader.y) * t,
  };
}

export interface ShotSegment {
  id: string;
  group: ShotGroup;
  positionMm: number;
  weightG: number;
  /** Milliseconds after the laid hold when this shot is essentially down. */
  settleMs: number;
  /** Angular damping rate for the segment above this shot. */
  dampingK: number;
  /** Cumulative mass from this shot down to the hook, grams. */
  massBelowG: number;
}

export interface SegmentPlan {
  shots: ShotSegment[];
  /** Lead / bulk settle time after the laid hold. */
  bulkSettleMs: number;
  /** Unshotted hooklength settle time after the laid hold. */
  hookSettleMs: number;
  /** Join (hooklength top) settles with the hook when there is free line. */
  joinSettleMs: number;
  /** Fall time after the laid hold before the free hooklength starts to leave the surface in earnest. */
  hookReleaseMs: number;
  hookDampingK: number;
  /** True when the lowest shot sits above the hooklength by a clear gap. */
  hasUnshottedHooklength: boolean;
  /** Full fall window after the laid hold. */
  totalFallMs: number;
  curve: number;
}

export interface SegmentContext {
  depthMm: number;
  pattern: PatternName;
  mainlineMm: number;
  hooklengthMm: number;
  hooklengthLineMm: number;
  allowanceG: number;
}

function distanceFromSurfaceMm(depthMm: number, positionFromHookMm: number): number {
  return Math.max(12, depthMm - positionFromHookMm);
}

function rawSettleMs(distanceMm: number, massG: number, area: number): number {
  const speed = terminalVelocity(massG, area);
  return distanceMm / Math.max(0.05, speed);
}

function settleMsFor(
  distanceMm: number,
  massG: number,
  area: number,
  kind: "bulk" | "dropper" | "hook" | "strung" | "olive",
): number {
  const raw = rawSettleMs(distanceMm, massG, area);
  if (kind === "bulk" || kind === "olive") return clamp(raw, 800, 1200);
  if (kind === "dropper") return clamp(raw, 1800, 2500);
  if (kind === "strung") return clamp(raw, 1900, 3100);
  return clamp(raw, 3500, 4500);
}

/**
 * Build absolute settle times for every shot and the free hooklength.
 * Times are measured from the moment the laid hold ends.
 */
export function planSegments(shot: readonly ShotItem[], context: SegmentContext): SegmentPlan {
  const depth = Math.max(context.depthMm, 1);
  const items = ordered(shot);
  const lead = leadShot(items, context.pattern);
  const strung = context.pattern === "strung" || (items.length > 0 && items.every((item) => item.group === "strung"));
  const lowest = items[items.length - 1];
  // Free hooklength is the span from the lowest shot down to the hook.
  // A shot parked on the hook leaves almost nothing to billow.
  const hasUnshottedHooklength = !lowest || lowest.positionMm > 28;

  // Mass below each shot, including that shot itself and the hook.
  const massFromBottom: number[] = new Array(items.length).fill(0);
  let running = HOOK_MASS_G + context.allowanceG * 0.25;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    running += Math.max(0, items[i]!.weightG);
    massFromBottom[i] = running;
  }

  const bulkMass = items
    .filter((item) => item.group === "bulk" || item.group === "olivette")
    .reduce((sum, item) => sum + Math.max(0, item.weightG), 0);
  const leadMass = Math.max(bulkMass, lead?.weightG ?? 0.1, 0.08);

  const segments: ShotSegment[] = items.map((item, index) => {
    const distance = distanceFromSurfaceMm(depth, item.positionMm);
    const area = shotDragArea(item.weightG, item.group);
    const massBelow = massFromBottom[index] ?? item.weightG;
    let kind: "bulk" | "dropper" | "hook" | "strung" | "olive" = "dropper";
    let mass = Math.max(0.01, item.weightG);
    if (item.group === "bulk" || (lead && item.id === lead.id && item.group !== "dropper" && item.group !== "strung")) {
      kind = item.group === "olivette" ? "olive" : "bulk";
      // The bulk falls as a cluster when several sit together.
      mass = item.group === "bulk" ? Math.max(mass, leadMass * 0.9) : Math.max(mass, leadMass);
    } else if (item.group === "olivette") {
      kind = "olive";
      mass = Math.max(mass, leadMass);
    } else if (item.group === "strung" || strung) {
      kind = "strung";
    } else if (item.group === "locking" && lead && Math.abs(item.positionMm - lead.positionMm) <= 24) {
      kind = "olive";
      mass = Math.max(mass, lead.weightG);
    }

    let settle = settleMsFor(distance, mass, area, kind);
    if (kind === "dropper" || kind === "strung") {
      const bulkRef = settleMsFor(
        distanceFromSurfaceMm(depth, lead?.positionMm ?? item.positionMm),
        leadMass,
        shotDragArea(leadMass, "bulk"),
        "bulk",
      );
      settle = Math.max(settle, bulkRef * (kind === "strung" ? 1.7 : 1.6));
      settle = clamp(settle, kind === "strung" ? 1900 : 1800, kind === "strung" ? 3100 : 2500);
      // Lower shot on a string take longer than higher ones.
      settle += (1 - item.positionMm / depth) * (kind === "strung" ? 420 : 180);
      settle = clamp(settle, kind === "strung" ? 1900 : 1800, kind === "strung" ? 3100 : 2500);
    }

    const lineArea = lineDragArea(distance, (context.mainlineMm + context.hooklengthLineMm) / 2);
    const k = angularDampingK(massBelow, area + lineArea * 0.25);
    return {
      id: item.id,
      group: item.group,
      positionMm: item.positionMm,
      weightG: item.weightG,
      settleMs: settle,
      dampingK: kind === "bulk" || kind === "olive" ? clamp(k, 2.9, 4.2) : clamp(k, 0.95, 2.6),
      massBelowG: massBelow,
    };
  });

  // Align locking shot beside an olivette with the olivette settle.
  const olive = items.find((item) => item.group === "olivette");
  if (olive) {
    const oliveSeg = segments.find((entry) => entry.id === olive.id);
    if (oliveSeg) {
      for (const item of items) {
        if (item.group !== "locking" || Math.abs(item.positionMm - olive.positionMm) > 24) continue;
        const seg = segments.find((entry) => entry.id === item.id);
        if (!seg) continue;
        seg.settleMs = oliveSeg.settleMs;
        seg.dampingK = oliveSeg.dampingK;
      }
    }
  }

  const leadSeg = lead ? segments.find((entry) => entry.id === lead.id) : undefined;
  const bulkSettleMs = leadSeg?.settleMs ?? 1000;

  const freeLength = hasUnshottedHooklength ? Math.max(24, lowest?.positionMm ?? context.hooklengthMm) : 0;
  const hookArea =
    lineDragArea(Math.max(freeLength, context.hooklengthMm * 1.4), context.hooklengthLineMm) +
    shotDragArea(HOOK_MASS_G, "dropper") * 0.7;
  const hookMass = HOOK_MASS_G + Math.max(0.002, context.hooklengthMm * context.hooklengthLineMm * 0.00055);
  const hookReleaseMs = hasUnshottedHooklength ? bulkSettleMs * 0.88 : 0;
  let hookSettleMs: number;
  if (hasUnshottedHooklength) {
    // Keep a clear billow after the float cocks: another 2–3 s on the free end.
    // Longer free line below the shot keeps the hook swinging for longer.
    const fromDrag = rawSettleMs(distanceFromSurfaceMm(depth, 0), hookMass, hookArea);
    hookSettleMs = clamp(bulkSettleMs + 1950 + freeLength * 2.8 + Math.min(900, fromDrag * 0.08), 3500, 4800);
  } else {
    hookSettleMs = clamp(Math.max(bulkSettleMs * 1.08, bulkSettleMs + 60), 820, 1350);
  }

  const hookDampingK = hasUnshottedHooklength
    ? clamp(angularDampingK(hookMass, hookArea), 0.7, 0.9)
    : clamp(leadSeg?.dampingK ?? 3.2, 2.5, 4);

  const slowestShot = segments.reduce((slow, entry) => Math.max(slow, entry.settleMs), 0);
  const totalFallMs = Math.max(hookSettleMs, slowestShot) + 160;

  const highest = items[0];
  const spread = highest && lowest ? (highest.positionMm - lowest.positionMm) / depth : 0;
  let curve = 12;
  if (strung) curve = 24 + spread * 16;
  else if (items.some((item) => item.group === "olivette")) curve = 8;
  else if (items.some((item) => item.group === "bulk")) curve = 14;
  else curve = 16;

  return {
    shots: segments,
    bulkSettleMs,
    hookSettleMs,
    joinSettleMs: hasUnshottedHooklength
      ? Math.min(hookSettleMs, hookReleaseMs + (hookSettleMs - hookReleaseMs) * 0.78)
      : hookSettleMs,
    hookReleaseMs,
    hookDampingK,
    hasUnshottedHooklength,
    totalFallMs,
    curve,
  };
}

export function shotSegment(plan: SegmentPlan, id: string): ShotSegment | undefined {
  return plan.shots.find((shot) => shot.id === id);
}

export function shotSwingProgress(plan: SegmentPlan, id: string, fallMs: number): number {
  const shot = shotSegment(plan, id);
  if (!shot) return segmentProgress(fallMs, plan.bulkSettleMs);
  return swingProgress(fallMs, shot.settleMs, shot.dampingK);
}

function releasedFallMs(fallMs: number, releaseMs: number): number {
  return Math.max(0, fallMs - releaseMs);
}

export function hookSwingProgress(plan: SegmentPlan, fallMs: number): number {
  const local = releasedFallMs(fallMs, plan.hookReleaseMs);
  const window = Math.max(180, plan.hookSettleMs - plan.hookReleaseMs);
  return swingProgress(local, window, plan.hookDampingK);
}

export function joinSwingProgress(plan: SegmentPlan, fallMs: number): number {
  const local = releasedFallMs(fallMs, plan.hookReleaseMs * 0.92);
  const window = Math.max(180, plan.joinSettleMs - plan.hookReleaseMs * 0.92);
  return swingProgress(local, window, plan.hookDampingK * 1.08);
}

/**
 * Sideways bow that fades as a shot settles, without tying every shot to one global clock.
 */
export function segmentCurveOffset(
  progress: number,
  straighten: number,
  curve: number,
  index: number,
  count: number,
): number {
  const bow = Math.sin(Math.PI * clamp01(progress)) * (1 - straighten);
  const along = count <= 1 ? 0.5 : index / (count - 1);
  return curve * bow * (0.35 + along) * easeInOut(1 - progress * 0.35);
}
