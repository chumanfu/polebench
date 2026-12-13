import {
  displayGrams,
  mmToFeetInches,
  mmToMetres,
  type DisplayUnit,
  type PresentationState,
} from "../../engine/index.js";
import { MM_PER_INCH } from "../../engine/constants.js";

export function formatGrams(grams: number, digits = 2): string {
  const rounded = digits === 2 ? displayGrams(grams) : Math.round(grams * 10 ** digits) / 10 ** digits;
  return `${rounded.toFixed(digits)} g`;
}

export function formatLength(mm: number, unit: DisplayUnit): string {
  if (unit === "m") {
    const metres = mmToMetres(mm);
    const digits = metres >= 1 ? 2 : 3;
    return `${metres.toFixed(digits)} m`;
  }
  const { feet, inches } = mmToFeetInches(mm);
  if (feet === 0) return `${trimInch(inches)} in`;
  if (inches === 0) return `${feet} ft`;
  return `${feet} ft ${trimInch(inches)} in`;
}

function trimInch(inches: number): string {
  return Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
}

export function formatState(state: PresentationState, gramsShortG: number, gramsOverG: number): string {
  if (state === "cocked") return "Cocked";
  if (state === "sitting-high") return `Sitting high, ${formatGrams(gramsShortG, 3)} short`;
  return `Sitting low, ${formatGrams(gramsOverG, 3)} over`;
}

export function nudgeLabel(unit: DisplayUnit): string {
  if (unit === "m") return "0.005 m";
  const inches = 5 / MM_PER_INCH;
  return `${inches.toFixed(1)} in`;
}

export function patternLabel(pattern: string): string {
  switch (pattern) {
    case "bulk-plus-droppers":
      return "Bulk plus droppers";
    case "bulk-only":
      return "Bulk only";
    case "strung":
      return "Strung shot";
    case "olivette":
      return "Olivette";
    case "locking-shot":
      return "Locking shot";
    case "edited":
      return "Edited";
    default:
      return pattern;
  }
}

export function shotLabel(size: string | undefined, olivetteMarkingG: number | undefined): string {
  if (olivetteMarkingG !== undefined) return `Olivette ${formatGrams(olivetteMarkingG, 3)}`;
  return size ?? "Shot";
}
