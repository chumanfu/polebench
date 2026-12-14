import {
  checkBuoyancy,
  type BuoyancyResult,
  type PresentationState,
  type Rig,
} from "../../engine/index.js";
import { floatProfile, type FloatProfile } from "./float-profile.js";
import { hookExtent, hookShape } from "./hook-profile.js";
import { groupShotCallouts, layoutLabels, type PlacedLabel } from "./label-layout.js";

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
}

const LABEL_HEIGHT = 18;

export function presentationWaterline(
  state: PresentationState,
  buoyancy: BuoyancyResult,
  bristleLength: number,
  bodyLength: number,
): number {
  const capacity = Math.max(buoyancy.capacityG, 0.01);
  if (state === "cocked") {
    // A short tip, under half the bristle, stays above the surface.
    return bristleLength * 0.28;
  }
  if (state === "sitting-high") {
    const fraction = Math.min(1, buoyancy.gramsShortG / capacity);
    // More bristle, then the shoulder, then most of the body.
    return bristleLength * (0.45 + fraction * 0.55) + bodyLength * Math.min(0.82, fraction * 1.15);
  }
  const fraction = Math.min(1, buoyancy.gramsOverG / Math.max(0.08, capacity * 0.35));
  if (buoyancy.gramsOverG >= 0.12 || fraction >= 0.98) {
    // Tip fully under.
    return -2;
  }
  return bristleLength * (0.28 - fraction * 0.22);
}

export function floatMetrics(rig: Rig, buoyancy: BuoyancyResult, depthPx: number): FloatMetrics {
  const profile = floatProfile(rig.float);
  const bodyLength = 112 * profile.sizeScale;
  const bodyWidth = bodyLength * profile.widthRatio;
  const bristleLength = bodyLength * profile.bristleRatio;
  const bristleWidth = Math.max(2.2, bodyWidth * profile.bristleThickness);
  const wantedStem = bodyLength * profile.stemRatio;
  // Keep the stem long, but leave room for the shot on a shallow drawing.
  const stemLength = Math.min(wantedStem, Math.max(bodyLength * 1.35, depthPx * 0.36));
  const stemWidth = profile.stemKind === "wire" ? 3.1 : 2.7;
  const waterlineFromTip = presentationWaterline(
    buoyancy.state,
    buoyancy,
    bristleLength,
    bodyLength,
  );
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
  };
}

export function yForDepth(positionFromHookMm: number, depthMm: number, waterY: number, hookY: number): number {
  const depth = Math.max(depthMm, 1);
  const t = Math.min(1, Math.max(0, positionFromHookMm / depth));
  return hookY - t * (hookY - waterY);
}

export function buildScene(rig: Rig, width = 360): RigScene {
  const buoyancy = checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG);
  const calloutGuess = groupShotCallouts(rig.shot, (mm) => mm);
  const labelRoom = Math.max(0, calloutGuess.length - 4) * 8;
  const height = 700 + labelRoom;
  const bedY = height - 64;
  const hookY = bedY - hookExtent(hookShape(rig.hook), rig.hook.size) - 14;
  const provisionalWater = 150;
  const metrics = floatMetrics(rig, buoyancy, hookY - provisionalWater);
  const floatTopWanted = provisionalWater - metrics.waterlineFromTip;
  const waterY = floatTopWanted < 10 ? provisionalWater + (10 - floatTopWanted) : provisionalWater;
  const floatTop = waterY - metrics.waterlineFromTip;
  const lineX = width * 0.4;
  const joinY = yForDepth(rig.hooklength.lengthMm, rig.depthMm, waterY, hookY);

  const callouts = groupShotCallouts(rig.shot, (mm) => yForDepth(mm, rig.depthMm, waterY, hookY));
  const labels = layoutLabels(
    callouts.map((callout) => ({
      id: callout.id,
      anchorY: callout.anchorY,
      text: callout.text,
      height: LABEL_HEIGHT,
    })),
    { top: waterY + 8, bottom: hookY - 6, gap: 6 },
  );

  const depthTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
    y: waterY + fraction * (hookY - waterY),
    label: fraction === 0 ? "0" : fraction === 1 ? "depth" : "",
  }));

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
  };
}

export function shotRadius(weightG: number, olivette: boolean): number {
  if (olivette) return 8.5;
  if (weightG >= 0.3) return 8.2;
  if (weightG >= 0.1) return 7.2;
  if (weightG >= 0.05) return 6.4;
  if (weightG >= 0.03) return 5.6;
  return 5;
}
