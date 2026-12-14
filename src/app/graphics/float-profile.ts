import type { FloatInput } from "../../engine/index.js";
import { findFloat } from "../lib/library.js";

export type FloatFamily =
  | "slim-f1"
  | "carp-pellet"
  | "roach"
  | "stubby"
  | "dibber"
  | "diamond";

export type BristleColour = "orange" | "lime" | "yellow";
export type StemKind = "carbon" | "wire" | "glass";

export interface FloatProfile {
  family: FloatFamily;
  /** Body width divided by body length. About 0.25 is the slim 1:4 look. */
  widthRatio: number;
  /** Where the body is widest, as a fraction of body length from the shoulder. */
  widestAt: number;
  bristleColour: BristleColour;
  /** Bristle length divided by body length. */
  bristleRatio: number;
  /** Drawn bristle thickness relative to body width. */
  bristleThickness: number;
  stemKind: StemKind;
  /** Stem length divided by body length. */
  stemRatio: number;
  /** Visual size nudge from capacity. Clamped so a phone drawing stays stable. */
  sizeScale: number;
}

const FAMILY_BY_ID: Record<string, FloatFamily> = {
  F01: "dibber",
  F02: "dibber",
  F03: "dibber",
  F04: "dibber",
  F05: "stubby",
  F06: "stubby",
  F07: "stubby",
  F08: "stubby",
  F09: "slim-f1",
  F10: "slim-f1",
  F11: "slim-f1",
  F12: "slim-f1",
  F13: "roach",
  F14: "roach",
  F15: "roach",
  F16: "roach",
  F17: "carp-pellet",
  F18: "diamond",
  F19: "diamond",
  F20: "diamond",
  F21: "diamond",
  F22: "diamond",
  F23: "diamond",
  F24: "diamond",
  F25: "diamond",
  F26: "diamond",
  F27: "roach",
  F28: "roach",
  F29: "slim-f1",
};

function textOf(float: FloatInput): string {
  const library = float.libraryId ? findFloat(float.libraryId) : undefined;
  return [library?.label, float.shape, float.stem, float.rating]
    .filter((part): part is string => Boolean(part))
    .join(" ")
    .toLowerCase();
}

export function familyFromFloat(float: FloatInput): FloatFamily {
  const known = float.libraryId ? FAMILY_BY_ID[float.libraryId] : undefined;
  if (known) return known;
  const text = textOf(float);
  if (/\bdibber\b/.test(text)) return "dibber";
  if (/\b(stubby|margin|short round|short margin)\b/.test(text)) return "stubby";
  if (/\b(roach|silver|canal)\b/.test(text)) return "roach";
  if (/\b(diamond|carp|heavy|deep)\b/.test(text)) return "diamond";
  if (/\b(pellet|rugby)\b/.test(text)) return "carp-pellet";
  if (/\b(slim|pencil|f1)\b/.test(text)) return "slim-f1";
  if (float.capacityG >= 0.8) return "diamond";
  if (float.capacityG >= 0.45) return "carp-pellet";
  if (float.capacityG <= 0.12) return "roach";
  return "slim-f1";
}

function stemFromText(text: string, family: FloatFamily): StemKind {
  if (/\bwire\b|\bniti\b/.test(text)) return "wire";
  if (/\bglass\b/.test(text)) return "glass";
  if (/\bcarbon\b/.test(text)) return "carbon";
  if (family === "carp-pellet" || family === "dibber" || family === "diamond") return "wire";
  if (family === "stubby") return "glass";
  return "carbon";
}

function colourFromText(text: string, family: FloatFamily): BristleColour {
  if (/\blime\b|\bgreen\b/.test(text)) return "lime";
  if (/\byellow\b/.test(text)) return "yellow";
  if (/\borange\b|\bred\b/.test(text)) return "orange";
  if (family === "roach") return "lime";
  if (family === "dibber") return "yellow";
  return "orange";
}

function sizeScale(capacityG: number): number {
  const scaled = 0.86 + Math.min(1.2, Math.max(0.06, capacityG)) * 0.18;
  return Math.min(1.16, Math.max(0.88, scaled));
}

/** Silhouette used by the still drawing. Shape text never changes the shot maths. */
export function floatProfile(float: FloatInput): FloatProfile {
  const family = familyFromFloat(float);
  const text = textOf(float);
  const stemKind = stemFromText(text, family);
  const bristleColour = colourFromText(text, family);
  const size = sizeScale(float.capacityG);

  switch (family) {
    case "slim-f1":
      return {
        family,
        widthRatio: 0.23,
        widestAt: 0.5,
        bristleColour,
        bristleRatio: 0.98,
        bristleThickness: 0.16,
        stemKind,
        stemRatio: 2.7,
        sizeScale: size,
      };
    case "carp-pellet":
      return {
        family,
        widthRatio: 0.28,
        widestAt: 0.46,
        bristleColour,
        bristleRatio: 0.9,
        bristleThickness: 0.2,
        stemKind,
        stemRatio: 2.5,
        sizeScale: size,
      };
    case "roach":
      return {
        family,
        widthRatio: 0.24,
        widestAt: 0.58,
        bristleColour,
        bristleRatio: 1.02,
        bristleThickness: 0.13,
        stemKind,
        stemRatio: 2.8,
        sizeScale: size,
      };
    case "stubby":
      return {
        family,
        widthRatio: 0.42,
        widestAt: 0.48,
        bristleColour,
        bristleRatio: 0.62,
        bristleThickness: 0.22,
        stemKind,
        stemRatio: 1.35,
        sizeScale: size,
      };
    case "dibber":
      return {
        family,
        widthRatio: 0.38,
        widestAt: 0.42,
        bristleColour,
        bristleRatio: 0.42,
        bristleThickness: 0.46,
        stemKind,
        stemRatio: 1.15,
        sizeScale: size,
      };
    case "diamond":
      return {
        family,
        widthRatio: 0.3,
        widestAt: 0.4,
        bristleColour,
        bristleRatio: 0.88,
        bristleThickness: 0.2,
        stemKind,
        stemRatio: 2.6,
        sizeScale: size,
      };
  }
}

export function bristleFill(colour: BristleColour): string {
  if (colour === "lime") return "#b7e04c";
  if (colour === "yellow") return "#f0d24a";
  return "#f08a22";
}

export function stemStroke(kind: StemKind): string {
  if (kind === "wire") return "#5c6770";
  if (kind === "glass") return "#8d969c";
  return "#1a1d1f";
}
