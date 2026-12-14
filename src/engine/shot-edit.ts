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
export function constrainShotPosition(
  rig: Rig,
  shotId: string,
  rawMm: number,
  unit: DisplayUnit = rig.displayUnit,
): number {
  const current = rig.shot.find((item) => item.id === shotId);
  const step = snapStepMm(unit);
  const floor = Math.min(Math.max(step, 0.001), rig.depthMm);
  const ceiling = rig.depthMm;
  const snapped = snapPositionMm(rawMm, step);
  if (!current) return Math.min(ceiling, Math.max(floor, snapped));

  const others = rig.shot.filter((item) => item.id !== shotId).sort(byPosition);
  const below = [...others].reverse().find((item) => item.positionMm < current.positionMm - 1e-6);
  const above = others.find((item) => item.positionMm > current.positionMm + 1e-6);

  let min = floor;
  let max = ceiling;
  if (below) min = Math.max(min, below.positionMm + MIN_DRAG_GAP_MM);
  if (above) max = Math.min(max, above.positionMm - MIN_DRAG_GAP_MM);

  if (min > max) return current.positionMm;
  if (Math.abs(snapped - current.positionMm) < 1e-6) {
    return Math.min(ceiling, Math.max(floor, current.positionMm));
  }
  return Math.min(max, Math.max(min, snapped));
}

export function nudgeConstrained(
  rig: Rig,
  shotId: string,
  direction: -1 | 1,
  unit: DisplayUnit = rig.displayUnit,
): number | null {
  const current = rig.shot.find((item) => item.id === shotId);
  if (!current) return null;
  return constrainShotPosition(rig, shotId, current.positionMm + direction * snapStepMm(unit), unit);
}
