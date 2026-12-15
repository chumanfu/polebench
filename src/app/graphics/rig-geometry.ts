import {
  checkBuoyancy,
  type BuoyancyResult,
  type HookInput,
  type PresentationState,
  type Rig,
} from "../../engine/index.js";
import { floatProfile, type FloatProfile } from "./float-profile.js";
import { hookExtent, hookShape } from "./hook-profile.js";
import { groupShotCallouts, layoutLabels, type PlacedLabel } from "./label-layout.js";
import {
  floatSizeMm,
  hookOverallMm,
  olivetteSizeMm,
  shotDiameterMm,
  type FloatSizeMm,
} from "./real-size.js";

export interface FloatMetrics {
  profile: FloatProfile;
  bodyLength: number;
  bodyWidth: number;
  bristleLength: number;
  bristleWidth: number;
  stemLength: number;
  stemWidth: number;
  /** Distance from the bristle tip down to the waterline, in drawing units. */
  waterlineFromTip: number;
  totalLength: number;
  sizeMm: FloatSizeMm;
}

/** A skipped length of line. Positions are millimetres up from the hook. */
export interface LineBreak {
  /** Upper edge of the omitted span, closer to the float. */
  fromMm: number;
  /** Lower edge of the omitted span, closer to the hook. */
  toMm: number;
  omittedMm: number;
  yTop: number;
  yBottom: number;
  gapPx: number;
}

export interface RigScene {
  width: number;
  height: number;
  lineX: number;
  waterY: number;
  bedY: number;
  hookY: number;
  joinY: number;
  float: FloatMetrics;
  floatTop: number;
  labels: PlacedLabel[];
  buoyancy: BuoyancyResult;
  depthTicks: { y: number; label: string }[];
  /** One scale for float, shot, olivette, hook and line spacing. */
  pxPerMm: number;
  lineBreak: LineBreak | null;
  hookScale: number;
  fullLength: boolean;
}

const LABEL_HEIGHT = 18;
const BREAK_GAP_PX = 30;
/** Phone card height. A longer true-scale rig uses a break rather than a taller card. */
/** Ordinary commercial depths stay full length. A longer rig uses a break. */
export const MAX_SCENE_HEIGHT = 980;
const SKY_PX = 86;
const BED_PX = 58;
const MIN_BODY_PX = 26;
/** Still-drawing floor so a fine hook stays readable on the card. */
export const MIN_HOOK_PX = 16;
/**
 * Animation floor. True millimetre length × pxPerMm is often under 16 px;
 * the still floor would make the hook look oversized next to true-scale shot.
 * 8 px still reads as a hook with point detail on a phone-width SVG.
 */
export const ANIMATION_MIN_HOOK_PX = 8;
const MIN_SHOT_DIAMETER_PX = 6.4;
const MIN_STROKE_PX = 1.15;

/**
 * Held tolerance for the still drawing, in drawing pixels of the 360-wide scene.
 *
 * - Line spacing, float lengths, hook length and olivette length stay within
 *   1.5 px, or 4% of the scaled size, whichever is larger, of millimetres × pxPerMm.
 * - The stem uses that same scale. It is not shortened to fit the card.
 * - A split shot is drawn at its lead-sphere diameter. When that diameter is
 *   under 6.4 px the mark is raised to 6.4 px so it stays visible. Spacing is
 *   not changed by that floor.
 * - The hook is drawn at its millimetre length, raised to 16 px when that
 *   length would be smaller. The line scale is unchanged.
 * - Line stroke and stem width use a 1.15 px floor. True diameters are finer.
 * - When a break is used, every drawn span still uses the same pxPerMm. The
 *   omitted millimetres are the only length the picture does not show.
 */
export const DRAWING_TOLERANCE = {
  sizePx: 1.5,
  sizeRel: 0.04,
  minShotDiameterPx: MIN_SHOT_DIAMETER_PX,
  minStrokePx: MIN_STROKE_PX,
  minHookPx: MIN_HOOK_PX,
  animationMinHookPx: ANIMATION_MIN_HOOK_PX,
} as const;

/**
 * Scale so RigHook's design extent matches millimetre length × pxPerMm,
 * raised to `minPx` when the true size would be too small to read.
 */
export function hookDrawScale(
  hook: Pick<HookInput, "size" | "libraryId" | "pattern">,
  pxPerMm: number,
  minPx: number = MIN_HOOK_PX,
): number {
  const hookMm = hookOverallMm(hook);
  const hookDraw = Math.max(minPx, hookMm * Math.max(pxPerMm, 0));
  const baseExtent = hookExtent(hookShape(hook), hook.size);
  return hookDraw / Math.max(baseExtent, 1);
}

export function presentationWaterline(
  state: PresentationState,
  buoyancy: BuoyancyResult,
  bristleLength: number,
  bodyLength: number,
): number {
  const capacity = Math.max(buoyancy.capacityG, 0.01);
  if (state === "cocked") {
    return bristleLength * 0.28;
  }
  if (state === "sitting-high") {
    const fraction = Math.min(1, buoyancy.gramsShortG / capacity);
    return bristleLength * (0.45 + fraction * 0.55) + bodyLength * Math.min(0.82, fraction * 1.15);
  }
  const fraction = Math.min(1, buoyancy.gramsOverG / Math.max(0.08, capacity * 0.35));
  if (buoyancy.gramsOverG >= 0.12 || fraction >= 0.98) {
    return -2;
  }
  return bristleLength * (0.28 - fraction * 0.22);
}

export function readablePxPerMm(rig: Rig): number {
  const size = floatSizeMm(rig.float);
  // Shot and the hook stay on this scale. A part under its visibility floor is
  // drawn larger; the scale itself is set by the float body.
  return MIN_BODY_PX / size.bodyLength;
}

export function floatMetrics(rig: Rig, buoyancy: BuoyancyResult, pxPerMm: number): FloatMetrics {
  const profile = floatProfile(rig.float);
  const sizeMm = floatSizeMm(rig.float);
  const bodyLength = sizeMm.bodyLength * pxPerMm;
  const bodyWidth = sizeMm.bodyWidth * pxPerMm;
  const bristleLength = sizeMm.bristleLength * pxPerMm;
  const bristleWidth = Math.max(MIN_STROKE_PX, sizeMm.bristleWidth * pxPerMm);
  const stemLength = sizeMm.stemLength * pxPerMm;
  const stemWidth = Math.max(MIN_STROKE_PX, sizeMm.stemWidth * pxPerMm);
  const waterlineFromTip = presentationWaterline(buoyancy.state, buoyancy, bristleLength, bodyLength);
  return {
    profile,
    bodyLength,
    bodyWidth,
    bristleLength,
    bristleWidth,
    stemLength,
    stemWidth,
    waterlineFromTip,
    totalLength: bristleLength + bodyLength + stemLength,
    sizeMm,
  };
}

export function yForDepth(positionFromHookMm: number, depthMm: number, waterY: number, hookY: number): number {
  const depth = Math.max(depthMm, 1);
  const t = Math.min(1, Math.max(0, positionFromHookMm / depth));
  return hookY - t * (hookY - waterY);
}

export function positionY(scene: Pick<RigScene, "waterY" | "hookY" | "pxPerMm" | "lineBreak">, depthMm: number, positionFromHookMm: number): number {
  const fromHook = Math.min(depthMm, Math.max(0, positionFromHookMm));
  const gap = scene.lineBreak;
  if (!gap) return scene.waterY + (depthMm - fromHook) * scene.pxPerMm;
  if (fromHook >= gap.fromMm) return scene.waterY + (depthMm - fromHook) * scene.pxPerMm;
  if (fromHook <= gap.toMm) return scene.hookY - fromHook * scene.pxPerMm;
  const span = Math.max(gap.fromMm - gap.toMm, 0.001);
  const t = (gap.fromMm - fromHook) / span;
  return gap.yTop + t * (gap.yBottom - gap.yTop);
}

export function positionFromY(
  scene: Pick<RigScene, "waterY" | "hookY" | "pxPerMm" | "lineBreak">,
  depthMm: number,
  y: number,
): number {
  const gap = scene.lineBreak;
  if (!gap) {
    const fromWater = (y - scene.waterY) / Math.max(scene.pxPerMm, 0.0001);
    return Math.min(depthMm, Math.max(1, depthMm - fromWater));
  }
  if (y <= gap.yTop) {
    const fromWater = (y - scene.waterY) / Math.max(scene.pxPerMm, 0.0001);
    return Math.min(depthMm, Math.max(gap.fromMm, depthMm - fromWater));
  }
  if (y >= gap.yBottom) {
    const fromHook = (scene.hookY - y) / Math.max(scene.pxPerMm, 0.0001);
    return Math.min(gap.toMm, Math.max(1, fromHook));
  }
  const t = (y - gap.yTop) / Math.max(gap.yBottom - gap.yTop, 0.001);
  return gap.fromMm - t * (gap.fromMm - gap.toMm);
}

function chooseBreak(rig: Rig, depthMm: number, keptMm: number): { fromMm: number; toMm: number } {
  const omitted = Math.max(0, depthMm - keptMm);
  const occupied = [
    0,
    rig.hooklength.lengthMm,
    ...rig.shot.map((shot) => shot.positionMm),
  ];
  const highest = Math.max(...occupied, rig.hooklength.lengthMm);
  // Prefer the empty water between the stem and the highest shot or join.
  const topClear = Math.min(depthMm - 8, highest + 24);
  const bottomClear = Math.max(highest + 12, depthMm - omitted);
  if (bottomClear > topClear && depthMm - topClear >= omitted * 0.35) {
    const fromMm = Math.min(depthMm - 4, Math.max(topClear + omitted, topClear + 8));
    const toMm = Math.max(highest + 8, fromMm - omitted);
    if (fromMm - toMm > 4) return { fromMm, toMm };
  }
  const mid = depthMm * 0.55;
  const fromMm = Math.min(depthMm - 6, mid + omitted / 2);
  const toMm = Math.max(6, fromMm - omitted);
  return { fromMm, toMm };
}

export function buildScene(rig: Rig, width = 360): RigScene {
  const buoyancy = checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG);
  const readable = readablePxPerMm(rig);
  const hookMm = hookOverallMm(rig.hook);
  const hookPx = Math.max(MIN_HOOK_PX, hookMm * readable);
  const availableLine = MAX_SCENE_HEIGHT - SKY_PX - BED_PX - hookPx - 18;
  const fit = availableLine / Math.max(rig.depthMm, 1);
  const fitsAtReadable = fit + 1e-6 >= readable;
  // A short rig can take the fitting scale, capped so a 6 in depth does not
  // enlarge the float past a phone-readable size. Parts stay in proportion.
  let pxPerMm = fitsAtReadable ? Math.min(fit, 0.92) : readable;
  let useBreak = !fitsAtReadable;
  let chosen: { fromMm: number; toMm: number } | null = null;
  if (useBreak) {
    const keptMm = Math.max(80, (availableLine - BREAK_GAP_PX) / pxPerMm);
    chosen = chooseBreak(rig, rig.depthMm, keptMm);
    const gapHasShot = rig.shot.some((shot) => shot.positionMm < chosen!.fromMm && shot.positionMm > chosen!.toMm);
    const gapHasJoin = rig.hooklength.lengthMm < chosen.fromMm && rig.hooklength.lengthMm > chosen.toMm;
    if (gapHasShot || gapHasJoin || chosen.fromMm - chosen.toMm < 20) {
      // No empty span can hold the omitted length. Fit the full depth on one smaller scale.
      useBreak = false;
      chosen = null;
      pxPerMm = Math.min(pxPerMm, fit);
    }
  }

  const metrics = floatMetrics(rig, buoyancy, pxPerMm);
  const provisionalWater = Math.max(SKY_PX, metrics.waterlineFromTip + 12);
  const floatTopWanted = provisionalWater - metrics.waterlineFromTip;
  const waterY = floatTopWanted < 10 ? provisionalWater + (10 - floatTopWanted) : provisionalWater;

  let lineBreak: LineBreak | null = null;
  let hookY: number;
  if (useBreak && chosen) {
    const yTop = waterY + (rig.depthMm - chosen.fromMm) * pxPerMm;
    const yBottom = yTop + BREAK_GAP_PX;
    hookY = yBottom + chosen.toMm * pxPerMm;
    lineBreak = {
      fromMm: chosen.fromMm,
      toMm: chosen.toMm,
      omittedMm: chosen.fromMm - chosen.toMm,
      yTop,
      yBottom,
      gapPx: BREAK_GAP_PX,
    };
  } else {
    hookY = waterY + rig.depthMm * pxPerMm;
  }
  const fullLength = lineBreak === null;

  const hookDraw = Math.max(MIN_HOOK_PX, hookMm * pxPerMm);
  const hookScale = hookDrawScale(rig.hook, pxPerMm, MIN_HOOK_PX);
  const bedY = hookY + hookDraw + 16;
  const height = Math.max(bedY + BED_PX, waterY + 180);
  const lineX = width * 0.4;
  const mapper = { waterY, hookY, pxPerMm, lineBreak };
  const joinY = positionY(mapper, rig.depthMm, rig.hooklength.lengthMm);
  const floatTop = waterY - metrics.waterlineFromTip;

  const callouts = groupShotCallouts(rig.shot, (mm) => positionY(mapper, rig.depthMm, mm));
  const labels = layoutLabels(
    callouts.map((callout) => ({
      id: callout.id,
      shotIds: callout.shotIds,
      anchorY: callout.anchorY,
      text: callout.text,
      height: LABEL_HEIGHT,
    })),
    { top: waterY + 8, bottom: hookY - 6, gap: 6 },
  );

  const depthTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => {
    const positionMm = rig.depthMm * (1 - fraction);
    return {
      y: positionY(mapper, rig.depthMm, positionMm),
      label: fraction === 0 ? "0" : fraction === 1 ? "depth" : "",
    };
  });

  return {
    width,
    height,
    lineX,
    waterY,
    bedY,
    hookY,
    joinY,
    float: metrics,
    floatTop,
    labels,
    buoyancy,
    depthTicks,
    pxPerMm,
    lineBreak,
    hookScale,
    fullLength,
  };
}

export function shotRadiusPx(
  shot: Pick<import("../../engine/index.js").ShotItem, "weightG" | "group" | "olivetteMarkingG">,
  pxPerMm: number,
): number {
  const diameter = shotDiameterMm(shot) * pxPerMm;
  return Math.max(MIN_SHOT_DIAMETER_PX, diameter) / 2;
}

export function olivetteRadiiPx(grams: number, pxPerMm: number): { rx: number; ry: number } {
  const size = olivetteSizeMm(grams);
  return {
    rx: Math.max(MIN_SHOT_DIAMETER_PX * 0.55, (size.width * pxPerMm) / 2),
    ry: Math.max(MIN_SHOT_DIAMETER_PX, (size.length * pxPerMm) / 2),
  };
}

/** @deprecated Use shotRadiusPx with the scene scale. Kept for the animation until it reads the scene scale. */
export function shotRadius(weightG: number, olivette: boolean): number {
  if (olivette) return 8.5;
  if (weightG >= 0.3) return 8.2;
  if (weightG >= 0.1) return 7.2;
  if (weightG >= 0.05) return 6.4;
  if (weightG >= 0.03) return 5.6;
  return 5;
}

export function lineStrokePx(diameterMm: number, pxPerMm: number): number {
  return Math.max(MIN_STROKE_PX, diameterMm * pxPerMm);
}
