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
  /** Hook anchor. Equals lineX unless the extra over-depth line lies on the bed. */
  hookX: number;
  waterY: number;
  bedY: number;
  hookY: number;
  joinY: number;
  /** Fishing length past the swim, in millimetres. Zero when the hook hangs above the bed. */
  overDepthMm: number;
  /** Horizontal scale for the line lying on the bed. Matches pxPerMm when that lay fits. */
  layPxPerMm: number;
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
/**
 * Fixed drawn height of an omitted span: slash marks for the collapsed line.
 * The omitted millimetres themselves do not add height.
 */
export const BREAK_GAP_PX = 36;
/** Clear water kept below the float stem before a break, in millimetres. */
const TOP_CLEAR_MM = 36;
/** Clear water kept above the highest shot or join before a break, in millimetres. */
const BOTTOM_CLEAR_MM = 40;
/** Smallest omitted span that still earns a break. */
const MIN_OMIT_MM = 50;
/**
 * Hard ceiling when a break is impossible (shot fills the line). Ordinary
 * commercial depths that fit at a readable scale stay full length under this.
 */
export const MAX_SCENE_HEIGHT = 980;
/**
 * Comfortable full-length card. A deeper rig that would exceed this at the
 * readable scale uses a compact break instead of filling MAX_SCENE_HEIGHT.
 */
export const PREFERRED_SCENE_HEIGHT = 760;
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
 * - The hook is drawn at its millimetre length. When a size-16 hook would be
 *   smaller than 16 px, every size is raised by the same factor so a size 8
 *   still draws larger than a size 20. The line scale is unchanged.
 * - Line stroke and stem width use a 1.15 px floor. True diameters are finer.
 * - When a break is used, every drawn span still uses the same pxPerMm. The
 *   omitted millimetres collapse into BREAK_GAP_PX; scene height follows the
 *   kept float and shot spans, not the full depth.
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
 * Drawn hook length in pixels.
 * True millimetre length × pxPerMm is kept when a size-16 hook already meets
 * `minPx`. Otherwise every size is scaled from that floored size-16 length,
 * so changing UK size still changes the drawing.
 */
export function hookDrawnPx(
  hook: Pick<HookInput, "size" | "libraryId" | "pattern">,
  pxPerMm: number,
  minPx: number = MIN_HOOK_PX,
): number {
  const mm = hookOverallMm(hook);
  const scale = Math.max(pxPerMm, 0);
  const truePx = mm * scale;
  const refMm = hookOverallMm({ ...hook, size: 16 });
  const refTrue = refMm * scale;
  if (refTrue + 1e-6 >= minPx) return Math.max(minPx * 0.45, truePx);
  return minPx * (mm / Math.max(refMm, 0.001));
}

/**
 * Scale so RigHook's design extent matches the drawn hook length.
 */
export function hookDrawScale(
  hook: Pick<HookInput, "size" | "libraryId" | "pattern">,
  pxPerMm: number,
  minPx: number = MIN_HOOK_PX,
): number {
  const hookDraw = hookDrawnPx(hook, pxPerMm, minPx);
  const baseExtent = hookExtent(hookShape(hook), hook.size);
  return hookDraw / Math.max(baseExtent, 1);
}

/** Shortest bed lay that still reads as line lying on the bottom, in drawing pixels. */
export const MIN_BED_LAY_PX = 46;
/** Hook shank lies along the bed when the rig is over depth. */
export const OVERDEPTH_HOOK_ANGLE = -90;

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

type LineScene = Pick<
  RigScene,
  "waterY" | "hookY" | "bedY" | "pxPerMm" | "lineBreak" | "lineX" | "hookX" | "overDepthMm" | "layPxPerMm"
>;

function overDepthOf(scene: { overDepthMm?: number }): number {
  return scene.overDepthMm && scene.overDepthMm > 1e-6 ? scene.overDepthMm : 0;
}

/** Vertical y for a hanging position measured up from the bed contact. */
function hangingY(
  scene: Pick<RigScene, "waterY" | "bedY" | "hookY" | "pxPerMm" | "lineBreak">,
  swimMm: number,
  hangFromBedMm: number,
  overDepthMm: number,
): number {
  const hang = Math.min(swimMm, Math.max(0, hangFromBedMm));
  const gap = scene.lineBreak;
  if (!gap) return scene.bedY - hang * scene.pxPerMm;
  const fromMm = gap.fromMm - overDepthMm;
  const toMm = gap.toMm - overDepthMm;
  if (hang >= fromMm) return scene.waterY + (swimMm - hang) * scene.pxPerMm;
  if (hang <= toMm) return scene.bedY - hang * scene.pxPerMm;
  const span = Math.max(fromMm - toMm, 0.001);
  const t = (fromMm - hang) / span;
  return gap.yTop + t * (gap.yBottom - gap.yTop);
}

export function positionY(
  scene: Pick<RigScene, "waterY" | "hookY" | "bedY" | "pxPerMm" | "lineBreak"> &
    Partial<Pick<RigScene, "lineX" | "hookX" | "overDepthMm" | "layPxPerMm">>,
  depthMm: number,
  positionFromHookMm: number,
): number {
  return linePoint(scene, depthMm, positionFromHookMm).y;
}

export function linePoint(
  scene: Pick<RigScene, "waterY" | "hookY" | "bedY" | "pxPerMm" | "lineBreak"> &
    Partial<Pick<RigScene, "lineX" | "hookX" | "overDepthMm" | "layPxPerMm">>,
  depthMm: number,
  positionFromHookMm: number,
): { x: number; y: number } {
  const fromHook = Math.min(depthMm, Math.max(0, positionFromHookMm));
  const over = overDepthOf(scene);
  const lineX = scene.lineX ?? 0;
  if (over > 0 && fromHook <= over + 1e-6) {
    const lay = scene.layPxPerMm || scene.pxPerMm;
    return { x: lineX + (over - fromHook) * lay, y: scene.bedY };
  }
  if (over > 0) {
    const swimMm = Math.max(depthMm - over, 1);
    return { x: lineX, y: hangingY(scene, swimMm, fromHook - over, over) };
  }
  const gap = scene.lineBreak;
  let y: number;
  if (!gap) y = scene.waterY + (depthMm - fromHook) * scene.pxPerMm;
  else if (fromHook >= gap.fromMm) y = scene.waterY + (depthMm - fromHook) * scene.pxPerMm;
  else if (fromHook <= gap.toMm) y = scene.hookY - fromHook * scene.pxPerMm;
  else {
    const span = Math.max(gap.fromMm - gap.toMm, 0.001);
    const t = (gap.fromMm - fromHook) / span;
    y = gap.yTop + t * (gap.yBottom - gap.yTop);
  }
  return { x: lineX, y };
}

export function positionFromY(
  scene: Pick<RigScene, "waterY" | "hookY" | "bedY" | "pxPerMm" | "lineBreak"> &
    Partial<Pick<RigScene, "overDepthMm">>,
  depthMm: number,
  y: number,
): number {
  const over = overDepthOf(scene);
  if (over > 0) {
    if (y >= scene.bedY - 0.5) return 0;
    const swimMm = Math.max(depthMm - over, 1);
    const gap = scene.lineBreak;
    let hang: number;
    if (!gap) {
      hang = (scene.bedY - y) / Math.max(scene.pxPerMm, 0.0001);
    } else if (y <= gap.yTop) {
      hang = swimMm - (y - scene.waterY) / Math.max(scene.pxPerMm, 0.0001);
    } else if (y >= gap.yBottom) {
      hang = (scene.bedY - y) / Math.max(scene.pxPerMm, 0.0001);
    } else {
      const t = (y - gap.yTop) / Math.max(gap.yBottom - gap.yTop, 0.001);
      const fromMm = gap.fromMm - over;
      const toMm = gap.toMm - over;
      hang = fromMm - t * (fromMm - toMm);
    }
    return Math.min(depthMm, Math.max(over, hang + over));
  }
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

/** Closest line position for a drawing point, including the length lying on the bed. */
export function positionFromPoint(
  scene: LineScene,
  depthMm: number,
  x: number,
  y: number,
): number {
  const over = overDepthOf(scene);
  if (over > 0) {
    const lay = scene.layPxPerMm || scene.pxPerMm;
    const onLay = x >= scene.lineX - 2 && Math.abs(y - scene.bedY) <= Math.abs(x - scene.lineX) + 8;
    if (onLay && x >= scene.lineX) {
      const along = (x - scene.lineX) / Math.max(lay, 0.0001);
      return Math.min(over, Math.max(0, over - along));
    }
  }
  return positionFromY(scene, depthMm, y);
}

function highestOccupiedMm(rig: Rig): number {
  return Math.max(rig.hooklength.lengthMm, 0, ...rig.shot.map((shot) => shot.positionMm));
}

/** Millimetres of float that hang below the waterline at the current presentation. */
export function stemBelowWaterMm(rig: Rig, buoyancy: BuoyancyResult): number {
  const size = floatSizeMm(rig.float);
  const waterline = presentationWaterline(buoyancy.state, buoyancy, size.bristleLength, size.bodyLength);
  const total = size.bristleLength + size.bodyLength + size.stemLength;
  return Math.max(0, total - waterline);
}

/**
 * Compact break: keep the float stem (plus a little clear water) and the
 * shot/hooklength cluster (plus clear water above), and collapse the empty
 * middle into BREAK_GAP_PX. Returns null when there is no empty middle large
 * enough to omit.
 *
 * Shot that already sits in the float keep zone does not expand the bottom
 * cluster — that used to erase the break when a shot was dragged above the gap.
 * Shot in the would-be omit extends the bottom keep instead of abandoning the break.
 */
export function chooseCompactBreak(
  rig: Rig,
  buoyancy: BuoyancyResult,
): { fromMm: number; toMm: number } | null {
  const depthMm = Math.max(rig.depthMm, 1);
  const topKeepMm = stemBelowWaterMm(rig, buoyancy) + TOP_CLEAR_MM;
  const floatFloorMm = depthMm - topKeepMm;
  if (floatFloorMm <= 8) return null;

  const lowerOccupied = [
    rig.hooklength.lengthMm,
    ...rig.shot.map((shot) => shot.positionMm).filter((mm) => mm < floatFloorMm - 1e-6),
  ];
  const highestLower = Math.max(0, ...lowerOccupied);
  const toMm = Math.max(6, Math.min(floatFloorMm - MIN_OMIT_MM, highestLower + BOTTOM_CLEAR_MM));
  const fromMm = floatFloorMm;
  if (!(fromMm - toMm >= MIN_OMIT_MM) || fromMm <= toMm) return null;
  if (fromMm >= depthMm - 4) return null;
  return { fromMm, toMm };
}

/** Highest millimetre (from the hook) that sits on the drawn line below a break. */
export function drawnShotCeilingMm(
  scene: Pick<RigScene, "lineBreak">,
  depthMm: number,
): number {
  if (!scene.lineBreak) return depthMm;
  return scene.lineBreak.toMm;
}

export const OMITTED_LINE_MESSAGE =
  "That stretch of line is hidden by the break. Place shot on the drawn line below the break.";

/** True when a position sits in the omitted span or the tiny float keep above it. */
export function isHiddenByBreak(
  scene: Pick<RigScene, "lineBreak">,
  positionMm: number,
): boolean {
  const gap = scene.lineBreak;
  if (!gap) return false;
  return positionMm > gap.toMm + 1e-6;
}

export function buildScene(rig: Rig, width = 360): RigScene {
  const buoyancy = checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG);
  const readable = readablePxPerMm(rig);
  const hookPx = hookDrawnPx(rig.hook, readable, MIN_HOOK_PX);
  const fishingMm = Math.max(rig.depthMm, 1);
  const swimMm = Math.max(rig.swimDepthMm ?? rig.depthMm, 1);
  const belowHookMm = Math.max(0, swimMm - fishingMm);
  const overDepthMm = Math.max(0, fishingMm - swimMm);
  // Vertical column is the swim. Extra fishing length lies on the bed instead of hanging past it.
  const columnMm = swimMm;
  const layoutRig = overDepthMm > 1e-6 ? hangingLayoutRig(rig, overDepthMm) : rig;
  const availableLine = MAX_SCENE_HEIGHT - SKY_PX - BED_PX - hookPx - 18;
  const preferredLine = PREFERRED_SCENE_HEIGHT - SKY_PX - BED_PX - hookPx - 18;
  const fit = availableLine / columnMm;
  const columnAtReadable = columnMm * readable;
  const fitsAtReadable = fit + 1e-6 >= readable;
  const fitsPreferred = columnAtReadable <= preferredLine + 1e-6;
  // A short rig can take the fitting scale, capped so a 6 in depth does not
  // enlarge the float past a phone-readable size. Parts stay in proportion.
  // A longer swim or fishing length prefers a compact break over filling the max card.
  let pxPerMm = fitsAtReadable && fitsPreferred ? Math.min(fit, 0.92) : readable;
  let useBreak = !(fitsAtReadable && fitsPreferred);
  let chosen: { fromMm: number; toMm: number } | null = null;
  if (useBreak) {
    chosen = chooseCompactBreak(layoutRig, buoyancy);
    if (!chosen) {
      // No empty span can hold the omitted length. Fit the full column on one smaller scale.
      useBreak = false;
      pxPerMm = Math.min(pxPerMm, fit);
    }
  }

  const metrics = floatMetrics(rig, buoyancy, pxPerMm);
  const provisionalWater = Math.max(SKY_PX, metrics.waterlineFromTip + 12);
  const floatTopWanted = provisionalWater - metrics.waterlineFromTip;
  const waterY = floatTopWanted < 10 ? provisionalWater + (10 - floatTopWanted) : provisionalWater;

  let lineBreak: LineBreak | null = null;
  let contactY: number;
  const hangMm = overDepthMm > 1e-6 ? swimMm : fishingMm;
  if (useBreak && chosen) {
    const yTop = waterY + (hangMm - chosen.fromMm) * pxPerMm;
    const yBottom = yTop + BREAK_GAP_PX;
    contactY = yBottom + chosen.toMm * pxPerMm;
    lineBreak = {
      fromMm: chosen.fromMm + overDepthMm,
      toMm: chosen.toMm + overDepthMm,
      omittedMm: chosen.fromMm - chosen.toMm,
      yTop,
      yBottom,
      gapPx: BREAK_GAP_PX,
    };
  } else {
    contactY = waterY + hangMm * pxPerMm;
  }
  const fullLength = lineBreak === null;

  const hookDraw = hookDrawnPx(rig.hook, pxPerMm, MIN_HOOK_PX);
  const hookScale = hookDrawScale(rig.hook, pxPerMm, MIN_HOOK_PX);
  const lineX = width * 0.4;
  // Bed at swim depth. Extra line lies on that bed when fishing is longer than the swim.
  const bedY = overDepthMm > 1e-6 ? contactY : contactY + hookDraw + 16 + belowHookMm * pxPerMm;
  // Leave room for the hook lying to the right of the eye.
  const layRoom = Math.max(MIN_BED_LAY_PX, width - lineX - hookDraw - 18);
  let layPx = overDepthMm > 1e-6 ? overDepthMm * Math.min(pxPerMm, layRoom / overDepthMm) : 0;
  if (overDepthMm > 1e-6) layPx = Math.min(layRoom, Math.max(MIN_BED_LAY_PX, layPx));
  const layPxPerMm = overDepthMm > 1e-6 ? layPx / overDepthMm : pxPerMm;
  const hookX = overDepthMm > 1e-6 ? lineX + layPx : lineX;
  // Eye on the bed. The hook is rotated so the shank lies along the bottom.
  const hookY = overDepthMm > 1e-6 ? bedY : contactY;
  const height = Math.max(hookY + hookDraw + BED_PX, bedY + BED_PX, waterY + 180);
  const mapper = {
    waterY,
    hookY,
    bedY,
    pxPerMm,
    lineBreak,
    lineX,
    hookX,
    overDepthMm,
    layPxPerMm,
  };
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
    { top: waterY + 8, bottom: Math.min(hookY, bedY) - 6, gap: 6 },
  );

  const depthTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((fraction) => {
      const positionMm =
        overDepthMm > 1e-6 ? overDepthMm + swimMm * (1 - fraction) : fishingMm * (1 - fraction);
      return {
        positionMm,
        y: positionY(mapper, fishingMm, positionMm),
        label: fraction === 0 ? "0" : fraction === 1 ? "fishing" : "",
      };
    })
    .filter((tick) => {
      if (!lineBreak) return true;
      // Skip ticks that sit in the omitted span so they do not pile into the gap.
      return tick.positionMm >= lineBreak.fromMm || tick.positionMm <= lineBreak.toMm;
    })
    .map(({ y, label }) => ({ y, label }));

  if (Math.abs(swimMm - fishingMm) > 1) {
    depthTicks.push({ y: overDepthMm > 0 ? bedY - 8 : bedY - 8, label: "swim" });
  }

  return {
    width,
    height,
    lineX,
    hookX,
    waterY,
    bedY,
    hookY,
    joinY,
    overDepthMm,
    layPxPerMm,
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

/** Vertical layout rig: positions measured up from the bed contact, depth = swim. */
function hangingLayoutRig(rig: Rig, overDepthMm: number): Rig {
  const hang = (mm: number) => Math.max(0, mm - overDepthMm);
  return {
    ...rig,
    depthMm: Math.max(1, rig.depthMm - overDepthMm),
    hooklength: {
      ...rig.hooklength,
      lengthMm: Math.max(1, rig.hooklength.lengthMm - overDepthMm),
    },
    shot: rig.shot
      .filter((shot) => shot.positionMm > overDepthMm + 1e-6)
      .map((shot) => ({ ...shot, positionMm: hang(shot.positionMm) })),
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
