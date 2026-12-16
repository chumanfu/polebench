import { DEPTH_DECK_MAX_MM, DEPTH_SHALLOW_MAX_MM, MM_PER_FOOT, MM_PER_INCH } from "./constants.js";
import type { DepthBand } from "./types.js";

export function feetInchesToMm(feet: number, inches: number): number {
  return feet * MM_PER_FOOT + inches * MM_PER_INCH;
}

export function inchesToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

export function mmToMetres(mm: number): number {
  return mm / 1000;
}

export function metresToMm(metres: number): number {
  return metres * 1000;
}

export interface FeetInches {
  feet: number;
  inches: number;
}

/**
 * Convert stored millimetres to feet and inches for display.
 * Inches are rounded to the nearest tenth so a converted length can be shown
 * without pretending the stored millimetres changed.
 */
export function mmToFeetInches(mm: number): FeetInches {
  const totalInches = mm / MM_PER_INCH;
  let feet = Math.floor(totalInches / 12);
  let inches = Math.round((totalInches - feet * 12) * 10) / 10;
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function depthBand(depthMm: number): DepthBand {
  if (depthMm < DEPTH_SHALLOW_MAX_MM) return "shallow";
  if (depthMm <= DEPTH_DECK_MAX_MM) return "deck";
  return "deep";
}

/** Mainline depth: float to hooklength join. */
export function mainlineDepthMm(depthMm: number, hooklengthMm: number): number {
  return Math.max(0, depthMm - hooklengthMm);
}
