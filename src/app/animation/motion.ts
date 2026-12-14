import { depthBand, type DepthBand, type PresentationState } from "../../engine/index.js";

export type BiteKind = "lift" | "dip" | "slide" | "under";

export type MotionPhase = "laid" | "cocking" | "settling" | "settled" | "bite" | "held";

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

export interface BitePose {
  /** Positive moves the float down, into the water. */
  y: number;
  x: number;
  done: boolean;
  held: boolean;
}

const BITE_MS: Record<BiteKind, number> = {
  lift: 1600,
  dip: 1900,
  slide: 2200,
  under: 1400,
};

export function biteDurationMs(kind: BiteKind): number {
  return BITE_MS[kind];
}

/**
 * Bite travel from the current settled pose.
 * Dip and under put the tip under. Lift raises it. Slide moves a short way and returns.
 * Under stays down. The others finish back at the pose they started from.
 */
export function biteAt(kind: BiteKind, elapsedMs: number, bristleLength: number, reducedMotion: boolean): BitePose {
  const tip = Math.max(8, bristleLength);
  if (reducedMotion) {
    if (kind === "under") return { y: tip * 0.62 + 10, x: 0, done: true, held: true };
    return { y: 0, x: 0, done: true, held: false };
  }
  const duration = BITE_MS[kind];
  const t = elapsedMs / duration;
  if (kind === "lift") {
    const rise = tip * 0.28;
    if (t < 0.32) return { y: -rise * easeInOut(t / 0.32), x: 0, done: false, held: false };
    if (t < 0.48) return { y: -rise, x: 0, done: false, held: false };
    if (t < 1) return { y: -rise * (1 - easeInOut((t - 0.48) / 0.52)), x: 0, done: false, held: false };
    return { y: 0, x: 0, done: true, held: false };
  }
  if (kind === "dip") {
    const down = tip * 0.46;
    if (t < 0.28) return { y: down * easeInOut(t / 0.28), x: 0, done: false, held: false };
    if (t < 0.42) return { y: down, x: 0, done: false, held: false };
    if (t < 1) return { y: down * (1 - easeInOut((t - 0.42) / 0.58)), x: 0, done: false, held: false };
    return { y: 0, x: 0, done: true, held: false };
  }
  if (kind === "slide") {
    const across = 26;
    const dip = tip * 0.16;
    if (t < 0.34) {
      const u = easeInOut(t / 0.34);
      return { y: dip * u, x: across * u, done: false, held: false };
    }
    if (t < 0.52) return { y: dip, x: across, done: false, held: false };
    if (t < 1) {
      const u = 1 - easeInOut((t - 0.52) / 0.48);
      return { y: dip * u, x: across * u, done: false, held: false };
    }
    return { y: 0, x: 0, done: true, held: false };
  }
  const down = tip * 0.62 + 10;
  if (t < 1) return { y: down * easeInOut(t), x: 0, done: false, held: false };
  return { y: down, x: 0, done: true, held: true };
}

export function biteLabel(kind: BiteKind, state: PresentationState): string {
  const name =
    kind === "lift"
      ? "lift"
      : kind === "dip"
        ? "dip that returns"
        : kind === "slide"
          ? "slide away"
          : "float pulled under";
  const base = `Example: ${name}. Not a prediction.`;
  if (state === "cocked") return base;
  return `${base} This rig is not cocked.`;
}

/** Tip is fully under when the bristle tip is at or below the waterline. */
export function tipFullyUnder(floatTop: number, waterY: number): boolean {
  return floatTop >= waterY - 0.4;
}

export function visibleTipFraction(waterlineFromTip: number, bristleLength: number): number {
  if (bristleLength <= 0) return 0;
  return Math.max(0, waterlineFromTip) / bristleLength;
}
