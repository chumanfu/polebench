/**
 * Picker data taken from the starter library draft. Float, line and hook figures
 * are still for the owner to correct. Olivette gram steps (0.2 g to 12 g) live
 * in the engine as `OLIVETTE_STEPS_G`. Figures are generic specs, with no brand names.
 */

export interface LibraryFloat {
  id: string;
  label: string;
  capacityG: number;
  olderRating?: string;
}

export interface LibraryLine {
  id: string;
  diameterMm: number;
  breakingStrainLb?: string;
}

export interface LibraryHooklengthLength {
  id: string;
  label: string;
  lengthMm: number;
}

export interface LibraryHookPattern {
  id: string;
  label: string;
}

export const LIBRARY_FLOATS: readonly LibraryFloat[] = [
  { id: "F01", label: "Dibber, short wire stem", capacityG: 0.1, olderRating: "4x10" },
  { id: "F02", label: "Dibber, short wire stem", capacityG: 0.2, olderRating: "4x12" },
  { id: "F03", label: "Dibber, short wire stem", capacityG: 0.3, olderRating: "4x14" },
  { id: "F04", label: "Dibber or short shallow float, carbon stem", capacityG: 0.15 },
  { id: "F05", label: "Short round or rugby float", capacityG: 0.3, olderRating: "4x14" },
  { id: "F06", label: "Short round or rugby float", capacityG: 0.4 },
  { id: "F07", label: "Short round or rugby float", capacityG: 0.5, olderRating: "4x16" },
  { id: "F08", label: "Short margin float", capacityG: 0.6 },
  { id: "F09", label: "Slim or pencil float", capacityG: 0.2, olderRating: "4x12" },
  { id: "F10", label: "Slim or pencil float", capacityG: 0.3, olderRating: "4x14" },
  { id: "F11", label: "Slim or pencil float", capacityG: 0.4 },
  { id: "F12", label: "Slim or pencil float", capacityG: 0.5, olderRating: "4x16" },
  { id: "F13", label: "Rugby or round body, long stem", capacityG: 0.4 },
  { id: "F14", label: "Rugby or round body, long stem", capacityG: 0.5, olderRating: "4x16" },
  { id: "F15", label: "Rugby or round body, long stem", capacityG: 0.6 },
  { id: "F16", label: "Rugby or round body, long stem", capacityG: 0.75, olderRating: "4x18" },
  { id: "F17", label: "Rugby or round body, long stem", capacityG: 1, olderRating: "4x20" },
  { id: "F18", label: "Diamond or long carp body", capacityG: 0.4 },
  { id: "F19", label: "Diamond or long carp body", capacityG: 0.6 },
  { id: "F20", label: "Diamond or long carp body", capacityG: 0.8 },
  { id: "F21", label: "Diamond or long carp body", capacityG: 1, olderRating: "4x20" },
  { id: "F22", label: "Diamond or long carp body", capacityG: 1.25, olderRating: "5x20" },
  { id: "F23", label: "Diamond or long carp body", capacityG: 1.5, olderRating: "6x20" },
  { id: "F24", label: "Heavy deep float", capacityG: 2 },
  { id: "F25", label: "Heavy deep float", capacityG: 2.5 },
  { id: "F26", label: "Heavy deep float", capacityG: 3 },
  { id: "F27", label: "Fine silver slim, light stem", capacityG: 0.1 },
  { id: "F28", label: "Fine silver slim, light stem", capacityG: 0.2, olderRating: "4x12" },
  { id: "F29", label: "Canal-style light float", capacityG: 0.06, olderRating: "4x8" },
];

export const LIBRARY_MAINLINES: readonly LibraryLine[] = [
  { id: "L01", diameterMm: 0.1, breakingStrainLb: "about 2.3 lb to 2.4 lb" },
  { id: "L02", diameterMm: 0.12, breakingStrainLb: "about 3.4 lb to 3.6 lb" },
  { id: "L03", diameterMm: 0.14, breakingStrainLb: "about 4.5 lb" },
  { id: "L04", diameterMm: 0.16, breakingStrainLb: "about 5.1 lb to 5.5 lb" },
  { id: "L05", diameterMm: 0.18, breakingStrainLb: "about 6.8 lb to 6.9 lb" },
  { id: "L06", diameterMm: 0.2, breakingStrainLb: "about 7.1 lb to 8.2 lb" },
  { id: "L07", diameterMm: 0.22 },
  { id: "L08", diameterMm: 0.23, breakingStrainLb: "about 9.1 lb to 10.9 lb" },
];

export const LIBRARY_HOOKLENGTHS: readonly LibraryLine[] = [
  { id: "K01", diameterMm: 0.08, breakingStrainLb: "about 1.6 lb" },
  { id: "K02", diameterMm: 0.09 },
  { id: "K03", diameterMm: 0.1, breakingStrainLb: "about 2.3 lb to 2.4 lb" },
  { id: "K04", diameterMm: 0.11 },
  { id: "K05", diameterMm: 0.12, breakingStrainLb: "about 3.4 lb to 3.6 lb" },
  { id: "K06", diameterMm: 0.13 },
  { id: "K07", diameterMm: 0.14, breakingStrainLb: "about 4.5 lb" },
  { id: "K08", diameterMm: 0.16, breakingStrainLb: "about 5.1 lb to 5.5 lb" },
  { id: "K09", diameterMm: 0.17 },
  { id: "K10", diameterMm: 0.18, breakingStrainLb: "about 6.8 lb to 6.9 lb" },
  { id: "K11", diameterMm: 0.2, breakingStrainLb: "about 7.1 lb to 8.2 lb" },
  { id: "K12", diameterMm: 0.22 },
];

export const LIBRARY_HOOKLENGTH_LENGTHS: readonly LibraryHooklengthLength[] = [
  { id: "N01", label: "4 in", lengthMm: 101.6 },
  { id: "N02", label: "6 in", lengthMm: 152.4 },
  { id: "N03", label: "8 in", lengthMm: 203.2 },
  { id: "N04", label: "12 in", lengthMm: 304.8 },
];

export const LIBRARY_HOOK_PATTERNS: readonly LibraryHookPattern[] = [
  { id: "light-wide-gape", label: "Light wide gape" },
  { id: "fine-pellet", label: "Fine wire pellet or F1 hook" },
  { id: "fine-silver", label: "Long-shank or fine silver hook" },
  { id: "strong-wide-gape", label: "Strong wide gape" },
  { id: "margin", label: "Extra-strong margin hook" },
  { id: "paste", label: "Paste hook" },
  { id: "hair", label: "Hair or band hook" },
];

export const HOOK_SIZES = [8, 10, 12, 14, 16, 18, 20, 22, 24] as const;

export const RATING_CHOICES = [
  "3x10",
  "4x8",
  "4x10",
  "4x12",
  "4x14",
  "4x16",
  "4x18",
  "4x20",
  "5x20",
  "6x20",
] as const;

export function findFloat(id: string): LibraryFloat | undefined {
  return LIBRARY_FLOATS.find((item) => item.id === id);
}

export function findMainline(id: string): LibraryLine | undefined {
  return LIBRARY_MAINLINES.find((item) => item.id === id);
}

export function findHooklengthLine(id: string): LibraryLine | undefined {
  return LIBRARY_HOOKLENGTHS.find((item) => item.id === id);
}

export function findHooklengthLength(id: string): LibraryHooklengthLength | undefined {
  return LIBRARY_HOOKLENGTH_LENGTHS.find((item) => item.id === id);
}

export function findHookPattern(id: string): LibraryHookPattern | undefined {
  return LIBRARY_HOOK_PATTERNS.find((item) => item.id === id);
}
