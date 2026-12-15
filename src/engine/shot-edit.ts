import { NUDGE_MM, SNAP_INCH_MM } from "./constants.js";
import type { DisplayUnit, Rig, ShotItem } from "./types.js";

/** A dragged shot stops this far from a neighbour so it cannot pass through. */
export const MIN_DRAG_GAP_MM = 1;

export function snapStepMm(unit: DisplayUnit): number {
  return unit === "ft-in" ? SNAP_INCH_MM : NUDGE_MM;
}

export function snapPositionMm(positionMm: number, stepMm: number): number {
  if (!(stepMm > 0) || !Number.isFinite(positionMm)) return positionMm;
  return Math.round(positionMm / stepMm) * stepMm;
}

function byPosition(a: ShotItem, b: ShotItem): number {
  return a.positionMm - b.positionMm || a.id.localeCompare(b.id);
}

/**
 * Snap, keep the shot on the line, and stop it passing through a neighbour.
 *
 * Hard limits from the specification: position greater than 0 and no higher
 * than the depth (the float). The 4 in suggestion floor is a placement rule,
 * not a drag floor, so a manual move can sit closer to the hook.
 *
 * Minimum spacing: a shot cannot pass another shot. Neighbours stop
 * MIN_DRAG_GAP_MM apart. Shot that already share a position may stay together.
 * Two shot may share a position only when the angler placed them together.
 */
export interface ShotPlaceLimits {
  /** Optional ceiling in millimetres from the hook (inclusive). */
  maxMm?: number;
  /** Optional floor in millimetres from the hook (inclusive). */
  minMm?: number;
}

export function constrainShotPosition(
  rig: Rig,
  shotId: string,
  rawMm: number,
  unit: DisplayUnit = rig.displayUnit,
  limits: ShotPlaceLimits = {},
): number {
  const current = rig.shot.find((item) => item.id === shotId);
  const step = snapStepMm(unit);
  const floor = Math.min(Math.max(step, 0.001), rig.depthMm);
  const ceiling = rig.depthMm;
  const snapped = snapPositionMm(rawMm, step);
  if (!current) {
    const bounded = Math.min(ceiling, Math.max(floor, snapped));
    return clampToLimits(bounded, floor, ceiling, limits);
  }

  const others = rig.shot.filter((item) => item.id !== shotId).sort(byPosition);
  const below = [...others].reverse().find((item) => item.positionMm < current.positionMm - 1e-6);
  const above = others.find((item) => item.positionMm > current.positionMm + 1e-6);

  let min = floor;
  let max = ceiling;
  if (below) min = Math.max(min, below.positionMm + MIN_DRAG_GAP_MM);
  if (above) max = Math.min(max, above.positionMm - MIN_DRAG_GAP_MM);
  if (limits.minMm !== undefined) min = Math.max(min, limits.minMm);
  if (limits.maxMm !== undefined) max = Math.min(max, limits.maxMm);

  if (min > max) return current.positionMm;
  if (Math.abs(snapped - current.positionMm) < 1e-6) {
    return Math.min(max, Math.max(min, current.positionMm));
  }
  return Math.min(max, Math.max(min, snapped));
}

function clampToLimits(
  value: number,
  floor: number,
  ceiling: number,
  limits: ShotPlaceLimits,
): number {
  let min = floor;
  let max = ceiling;
  if (limits.minMm !== undefined) min = Math.max(min, limits.minMm);
  if (limits.maxMm !== undefined) max = Math.min(max, limits.maxMm);
  if (min > max) return Math.min(ceiling, Math.max(floor, value));
  return Math.min(max, Math.max(min, value));
}

export function nudgeConstrained(
  rig: Rig,
  shotId: string,
  direction: -1 | 1,
  unit: DisplayUnit = rig.displayUnit,
  limits: ShotPlaceLimits = {},
): number | null {
  const current = rig.shot.find((item) => item.id === shotId);
  if (!current) return null;
  return constrainShotPosition(
    rig,
    shotId,
    current.positionMm + direction * snapStepMm(unit),
    unit,
    limits,
  );
}

export type PlaceProposal =
  | { ok: true; positionMm: number }
  | { ok: false; message: string };

/**
 * Snap a clicked empty-line position for a new shot.
 * Same snap and line limits as drag. A stack on an existing shot is allowed;
 * a near miss inside the neighbour gap is refused.
 */
export function proposeNewShotPosition(
  rig: Rig,
  rawMm: number,
  unit: DisplayUnit = rig.displayUnit,
  limits: ShotPlaceLimits = {},
): PlaceProposal {
  if (!Number.isFinite(rawMm)) {
    return { ok: false, message: "That spot is not on the line." };
  }
  const step = snapStepMm(unit);
  const floor = Math.min(Math.max(step, 0.001), rig.depthMm);
  const ceiling = rig.depthMm;
  const snapped = snapPositionMm(rawMm, step);
  if (snapped < floor - 1e-6 || snapped > ceiling + 1e-6) {
    return {
      ok: false,
      message: "Shot must sit between the hook and the float.",
    };
  }
  let positionMm = Math.min(ceiling, Math.max(floor, snapped));
  if (limits.maxMm !== undefined && positionMm > limits.maxMm + 1e-6) {
    return {
      ok: false,
      message: "That stretch of line is hidden by the break. Place shot on the drawn line below the break.",
    };
  }
  if (limits.minMm !== undefined && positionMm < limits.minMm - 1e-6) {
    return {
      ok: false,
      message: "That stretch of line is hidden by the break. Place shot on the drawn line below the break.",
    };
  }
  positionMm = clampToLimits(positionMm, floor, ceiling, limits);
  for (const item of rig.shot) {
    const gap = Math.abs(item.positionMm - positionMm);
    if (gap < 1e-6) continue;
    if (gap < MIN_DRAG_GAP_MM) {
      return {
        ok: false,
        message: "That spot is too close to another shot. Pick another place or drag the shot that is already there.",
      };
    }
  }
  return { ok: true, positionMm };
}
