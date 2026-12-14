import { depthBand, type DepthBand } from "../../engine/index.js";

export type MotionPhase = "laid" | "cocking" | "settling" | "settled";

export const LAID_MS = 700;
export const SETTLE_MS = 780;
/**
 * Bristle laid almost flat on the water. 0 is upright.
 * Negative rotation lays the stem and the trailing line to the right,
 * away from the depth scale.
 */
export const LAID_ROTATION_DEG = -76;

export function cockDurationMs(band: DepthBand): number {
  if (band === "shallow") return 1800;
  if (band === "deck") return 2500;
  return 3400;
}

export function bandForDepth(depthMm: number): DepthBand {
  return depthBand(depthMm);
}

export function easeInOut(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t));
}

/**
 * The shot nearest the float leads. Lower shot follow, so the string
 * pays out through the depth instead of dropping as one block.
 */
export function shotFall(globalProgress: number, indexFromTop: number, count: number): number {
  if (count <= 1) return easeInOut(globalProgress);
  const lag = (indexFromTop / (count - 1)) * 0.32;
  const span = Math.max(0.2, 1 - lag);
  return easeInOut((globalProgress - lag) / span);
}

/**
 * One small overshoot, then rest. t is 0 at the start of the settle and 1 at the end.
 * Returns a fraction of the remaining travel, 1 meaning still fully short of the target.
 */
export function settleFraction(t: number): number {
  if (t <= 0) return 1;
  if (t >= 1) return 0;
  return Math.exp(-4.6 * t) * Math.cos(t * Math.PI * 1.05);
}

export interface IntroPose {
  phase: MotionPhase;
  /** 0 while laid, 1 when the string has reached its depths. */
  fall: number;
  rotationDeg: number;
  /** 0 at the laid height blend, 1 at the settled height. */
  heightBlend: number;
  settle: number;
}

export function introAt(elapsedMs: number, band: DepthBand, reducedMotion: boolean, cockMs = cockDurationMs(band)): IntroPose {
  if (reducedMotion) {
    return { phase: "settled", fall: 1, rotationDeg: 0, heightBlend: 1, settle: 0 };
  }
  if (elapsedMs < LAID_MS) {
    return { phase: "laid", fall: 0, rotationDeg: LAID_ROTATION_DEG, heightBlend: 0, settle: 0 };
  }
  const cockElapsed = elapsedMs - LAID_MS;
  if (cockElapsed < cockMs) {
    const t = cockElapsed / cockMs;
    const fall = easeInOut(t);
    return {
      phase: "cocking",
      fall,
      rotationDeg: LAID_ROTATION_DEG * (1 - easeInOut(Math.min(1, t / 0.72))),
      heightBlend: easeInOut(t),
      settle: 0,
    };
  }
  const settleElapsed = cockElapsed - cockMs;
  if (settleElapsed < SETTLE_MS) {
    const t = settleElapsed / SETTLE_MS;
    return {
      phase: "settling",
      fall: 1,
      rotationDeg: 0,
      heightBlend: 1,
      settle: settleFraction(t),
    };
  }
  return { phase: "settled", fall: 1, rotationDeg: 0, heightBlend: 1, settle: 0 };
}

export function introDurationMs(band: DepthBand, cockMs = cockDurationMs(band)): number {
  return LAID_MS + cockMs + SETTLE_MS;
}

/** Tip is fully under when the bristle tip is at or below the waterline. */
export function tipFullyUnder(floatTop: number, waterY: number): boolean {
  return floatTop >= waterY - 0.4;
}

export function visibleTipFraction(waterlineFromTip: number, bristleLength: number): number {
  if (bristleLength <= 0) return 0;
  return Math.max(0, waterlineFromTip) / bristleLength;
}
