import type { FloatInput, HookInput, ShotItem } from "../../engine/index.js";
import { floatProfile, type FloatFamily, type StemKind } from "./float-profile.js";
import { hookShape, hookSizeScale } from "./hook-profile.js";

/**
 * Drawing sizes in millimetres. The still rig uses these figures and one scale.
 * They are typical commercial sizes, not a measured sample of one make.
 *
 * Float lengths follow published slim overall lengths of about 140–160 mm
 * (Jazz 0.4 g carbon slim 140 mm with a 25 mm antenna; Rizov 0.2–0.5 g at
 * 140–161 mm) and the reference photo: body width about a fifth of body
 * length, a slim bristle, and a stem longer than the body.
 *
 * Shot diameters are lead spheres from the chart weight. Density 11.34 g/cm³.
 * Olivette length grows with the cube root of the gram marking.
 * Hook overall length uses the Fine Wide Gape shop figures: 9.9 mm at size 14,
 * 8.7 mm at size 16 and 7.1 mm at size 20, then the drawing's own size step.
 */

export const LEAD_DENSITY_G_PER_MM3 = 0.01134;

export interface FloatSizeMm {
  bodyLength: number;
  bodyWidth: number;
  bristleLength: number;
  bristleWidth: number;
  stemLength: number;
  stemWidth: number;
}

export interface OlivetteSizeMm {
  length: number;
  width: number;
}

/** Family sizes at a 0.40 g float. Capacity nudges every length by the cube root. */
const FAMILY_MM: Record<
  FloatFamily,
  { bodyLength: number; bodyWidth: number; bristleLength: number; bristleWidth: number; stemLength: number }
> = {
  "slim-f1": { bodyLength: 64, bodyWidth: 13.5, bristleLength: 28, bristleWidth: 1.6, stemLength: 92 },
  "carp-pellet": { bodyLength: 60, bodyWidth: 16.5, bristleLength: 32, bristleWidth: 2.1, stemLength: 88 },
  roach: { bodyLength: 56, bodyWidth: 13, bristleLength: 26, bristleWidth: 1.3, stemLength: 98 },
  stubby: { bodyLength: 44, bodyWidth: 18, bristleLength: 18, bristleWidth: 2.4, stemLength: 52 },
  dibber: { bodyLength: 36, bodyWidth: 14, bristleLength: 16, bristleWidth: 4.2, stemLength: 40 },
  diamond: { bodyLength: 70, bodyWidth: 20, bristleLength: 30, bristleWidth: 2.2, stemLength: 100 },
};

const STEM_WIDTH_MM: Record<StemKind, number> = {
  carbon: 1.15,
  glass: 1.25,
  wire: 1.35,
};

export function capacityScale(capacityG: number): number {
  const ratio = Math.max(0.06, capacityG) / 0.4;
  return Math.min(1.38, Math.max(0.74, Math.cbrt(ratio)));
}

export function floatSizeMm(float: FloatInput): FloatSizeMm {
  const profile = floatProfile(float);
  const base = FAMILY_MM[profile.family];
  const scale = capacityScale(float.capacityG);
  return {
    bodyLength: base.bodyLength * scale,
    bodyWidth: base.bodyWidth * scale,
    bristleLength: base.bristleLength * scale,
    bristleWidth: base.bristleWidth * scale,
    stemLength: base.stemLength * scale,
    stemWidth: STEM_WIDTH_MM[profile.stemKind] * Math.min(1.2, Math.max(0.9, scale)),
  };
}

export function sphereDiameterMm(weightG: number): number {
  const volume = Math.max(weightG, 0.001) / LEAD_DENSITY_G_PER_MM3;
  return 2 * Math.cbrt((3 * volume) / (4 * Math.PI));
}

export function shotDiameterMm(shot: Pick<ShotItem, "weightG" | "group" | "olivetteMarkingG">): number {
  if (shot.group === "olivette") return olivetteSizeMm(shot.olivetteMarkingG ?? shot.weightG).width;
  return sphereDiameterMm(shot.weightG);
}

export function olivetteSizeMm(grams: number): OlivetteSizeMm {
  const scale = Math.cbrt(Math.max(grams, 0.05) / 1);
  return {
    length: 18 * scale,
    width: 5.2 * scale,
  };
}

/** Overall hook length, eye or spade to the bottom of the bend. */
export function hookOverallMm(hook: Pick<HookInput, "size" | "libraryId" | "pattern">): number {
  const shape = hookShape(hook);
  // Fine Wide Gape is the length reference. Longer shanks add their extra drawing shank.
  const shapeFactor = shape.shank / 20;
  return 8.7 * hookSizeScale(hook.size) * shapeFactor;
}
