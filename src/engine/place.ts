import {
  BULK_ANCHOR_MM,
  DECK_DROPPER_GAP_MM,
  DEFAULT_STRUNG_GAP_MM,
  LOWEST_SHOT_MM,
  SHALLOW_BULK_GAP_MM,
  SHALLOW_DROPPER_GAP_MM,
  TOUCH_GAP_MM,
} from "./constants.js";
import type { DepthBand, ShotGroup, ShotItem, SuggestionFlag } from "./types.js";
import { shotWeightG, type ShotSize } from "./shot-scale.js";

export interface PlaceResult {
  shot: ShotItem[];
  flags: SuggestionFlag[];
}

function flag(code: SuggestionFlag["code"], message: string): SuggestionFlag {
  return { code, message };
}

function shotItem(
  id: string,
  size: ShotSize,
  positionMm: number,
  group: ShotGroup,
): ShotItem {
  return {
    id,
    size,
    weightG: shotWeightG(size),
    positionMm,
    group,
  };
}

function olivetteItem(id: string, markingG: number, positionMm: number): ShotItem {
  return {
    id,
    olivetteMarkingG: markingG,
    weightG: markingG,
    positionMm,
    group: "olivette",
  };
}

function clampTop(positionMm: number, depthMm: number): number {
  return Math.min(positionMm, depthMm);
}

/** Evenly compress a rising list of positions so the top stays at or under the depth. */
function compressPositions(positions: number[], depthMm: number): { positions: number[]; compressed: boolean } {
  if (positions.length === 0) return { positions, compressed: false };
  const top = positions[positions.length - 1] ?? 0;
  if (top <= depthMm) return { positions, compressed: false };
  const bottom = positions[0] ?? LOWEST_SHOT_MM;
  if (positions.length === 1) {
    return { positions: [clampTop(bottom, depthMm)], compressed: true };
  }
  const span = Math.max(depthMm - bottom, 0);
  const step = span / (positions.length - 1);
  const compressed = positions.map((_, index) => bottom + step * index);
  return { positions: compressed, compressed: true };
}

function stackPositions(bottomMm: number, count: number, depthMm: number): { positions: number[]; compressed: boolean } {
  const positions: number[] = [];
  for (let i = 0; i < count; i += 1) positions.push(bottomMm + i * TOUCH_GAP_MM);
  return compressPositions(positions, depthMm);
}

function dropperGap(band: DepthBand): number {
  return band === "shallow" ? SHALLOW_DROPPER_GAP_MM : DECK_DROPPER_GAP_MM;
}

function dropperPositions(
  count: number,
  band: DepthBand,
  ceilingMm: number,
  depthMm: number,
): { positions: number[]; flags: SuggestionFlag[] } {
  const flags: SuggestionFlag[] = [];
  if (count <= 0) return { positions: [], flags };
  const gap = dropperGap(band);
  const positions: number[] = [];
  for (let i = 0; i < count; i += 1) positions.push(LOWEST_SHOT_MM + i * gap);

  const highest = positions[positions.length - 1] ?? LOWEST_SHOT_MM;
  const limit = Math.min(ceilingMm, depthMm);
  if (highest <= limit && (positions[positions.length - 1] ?? 0) <= depthMm) {
    return { positions, flags };
  }

  const bottom = Math.min(LOWEST_SHOT_MM, depthMm);
  if (count === 1) {
    const position = Math.min(bottom, limit, depthMm);
    if (position !== LOWEST_SHOT_MM) {
      flags.push(flag("spacing-compressed", "The depth is too short for the decided dropper spacing."));
    }
    return { positions: [Math.max(position, Number.MIN_VALUE)], flags };
  }

  const topLimit = Math.max(Math.min(limit, depthMm), bottom);
  const step = (topLimit - bottom) / (count - 1);
  const compressed = Array.from({ length: count }, (_, index) => bottom + step * index);
  flags.push(flag("spacing-compressed", "The depth is too short for the decided dropper spacing."));
  return { positions: compressed, flags };
}

export function placeBulkPlusDroppers(input: {
  band: DepthBand;
  depthMm: number;
  dropperSizes: ShotSize[];
  bulkSizes: ShotSize[];
}): PlaceResult {
  const flags: SuggestionFlag[] = [];
  const bulkCeiling =
    input.band === "shallow"
      ? input.depthMm
      : Math.min(BULK_ANCHOR_MM, input.depthMm);

  const dropperCeiling =
    input.band === "shallow"
      ? input.depthMm
      : Math.max(bulkCeiling - TOUCH_GAP_MM, LOWEST_SHOT_MM);

  const droppers = dropperPositions(
    input.dropperSizes.length,
    input.band,
    dropperCeiling,
    input.depthMm,
  );
  flags.push(...droppers.flags);

  const highestDropper = droppers.positions[droppers.positions.length - 1] ?? 0;
  let bulkBottom: number;
  if (input.band === "shallow") {
    bulkBottom = highestDropper + SHALLOW_BULK_GAP_MM;
    if (bulkBottom > input.depthMm) {
      bulkBottom = input.depthMm;
      flags.push(
        flag("spacing-compressed", "The depth is too short for the bulk to start 4 in above the highest dropper."),
      );
    }
  } else if (input.depthMm >= BULK_ANCHOR_MM && highestDropper + TOUCH_GAP_MM <= BULK_ANCHOR_MM) {
    bulkBottom = BULK_ANCHOR_MM;
  } else {
    bulkBottom = Math.min(input.depthMm, Math.max(highestDropper + TOUCH_GAP_MM, Math.min(BULK_ANCHOR_MM, input.depthMm)));
    if (input.depthMm < BULK_ANCHOR_MM || bulkBottom !== BULK_ANCHOR_MM) {
      flags.push(
        flag(
          input.depthMm < BULK_ANCHOR_MM ? "placed-as-close-as-depth-allows" : "spacing-compressed",
          "The depth does not hold the bulk about 12 in from the hook with the droppers below it.",
        ),
      );
    }
  }

  const stack = stackPositions(bulkBottom, input.bulkSizes.length, input.depthMm);
  if (stack.compressed) {
    flags.push(flag("spacing-compressed", "The bulk stack was compressed to stay within the depth."));
  }

  const shot: ShotItem[] = [];
  let n = 1;
  input.dropperSizes.forEach((size, index) => {
    const position = droppers.positions[index] ?? LOWEST_SHOT_MM;
    shot.push(shotItem(`shot-${n}`, size, position, "dropper"));
    n += 1;
  });
  input.bulkSizes.forEach((size, index) => {
    const position = stack.positions[index] ?? bulkBottom;
    shot.push(shotItem(`shot-${n}`, size, position, "bulk"));
    n += 1;
  });
  return { shot, flags };
}

export function placeBulkOnly(input: {
  band: DepthBand;
  depthMm: number;
  bulkSizes: ShotSize[];
}): PlaceResult {
  const flags: SuggestionFlag[] = [];
  let bottom: number;
  if (input.band === "shallow") {
    bottom = Math.min(LOWEST_SHOT_MM, input.depthMm);
  } else if (input.depthMm >= BULK_ANCHOR_MM) {
    bottom = BULK_ANCHOR_MM;
  } else {
    bottom = input.depthMm;
    flags.push(
      flag("placed-as-close-as-depth-allows", "The depth cannot hold the bulk about 12 in from the hook."),
    );
  }
  const stack = stackPositions(bottom, input.bulkSizes.length, input.depthMm);
  if (stack.compressed) {
    flags.push(flag("spacing-compressed", "The bulk stack was compressed to stay within the depth."));
  }
  const shot = input.bulkSizes.map((size, index) =>
    shotItem(`shot-${index + 1}`, size, stack.positions[index] ?? bottom, "bulk"),
  );
  return { shot, flags };
}

export function placeStrung(input: {
  depthMm: number;
  sizes: ShotSize[];
  gapMm?: number;
}): PlaceResult {
  const flags: SuggestionFlag[] = [];
  const gap = input.gapMm ?? DEFAULT_STRUNG_GAP_MM;
  const count = input.sizes.length;
  const positions: number[] = [];
  for (let i = 0; i < count; i += 1) positions.push(LOWEST_SHOT_MM + i * gap);
  const fitted = compressPositions(positions, input.depthMm);
  if (fitted.compressed) {
    flags.push(flag("spacing-compressed", "The depth is too short for the strung gap."));
  }
  const shot = input.sizes.map((size, index) =>
    shotItem(`shot-${index + 1}`, size, fitted.positions[index] ?? LOWEST_SHOT_MM, "strung"),
  );
  return { shot, flags };
}

function olivettePosition(depthMm: number): { positionMm: number; flags: SuggestionFlag[] } {
  if (depthMm >= BULK_ANCHOR_MM) return { positionMm: BULK_ANCHOR_MM, flags: [] };
  return {
    positionMm: depthMm,
    flags: [
      flag(
        "placed-as-close-as-depth-allows",
        "The depth cannot hold the olivette about 12 in from the hook.",
      ),
    ],
  };
}

export function placeOlivette(input: {
  band: DepthBand;
  depthMm: number;
  markingG: number;
  dropperSizes: ShotSize[];
  locking: boolean;
}): PlaceResult {
  const flags: SuggestionFlag[] = [];
  const placed = olivettePosition(input.depthMm);
  flags.push(...placed.flags);
  const olivetteMm = placed.positionMm;

  const shot: ShotItem[] = [];
  let n = 1;

  if (input.dropperSizes.length > 0) {
    const ceiling = Math.max(olivetteMm - TOUCH_GAP_MM - (input.locking ? TOUCH_GAP_MM : 0), LOWEST_SHOT_MM);
    const droppers = dropperPositions(input.dropperSizes.length, input.band, ceiling, input.depthMm);
    flags.push(...droppers.flags);
    input.dropperSizes.forEach((size, index) => {
      shot.push(shotItem(`shot-${n}`, size, droppers.positions[index] ?? LOWEST_SHOT_MM, "dropper"));
      n += 1;
    });
  }

  if (input.locking) {
    const below = Math.max(olivetteMm - TOUCH_GAP_MM, Math.min(LOWEST_SHOT_MM, olivetteMm));
    shot.push(shotItem(`shot-${n}`, "No. 10", below, "locking"));
    n += 1;
  }

  shot.push(olivetteItem(`shot-${n}`, input.markingG, olivetteMm));
  n += 1;

  if (input.locking) {
    const above = Math.min(olivetteMm + TOUCH_GAP_MM, input.depthMm);
    shot.push(shotItem(`shot-${n}`, "No. 10", above, "locking"));
    if (above !== olivetteMm + TOUCH_GAP_MM) {
      flags.push(flag("spacing-compressed", "The upper locking shot was kept on the line."));
    }
  }

  return { shot, flags };
}

export function placeOlivetteBulk(input: {
  band: DepthBand;
  depthMm: number;
  markingG: number;
  dropperSizes: ShotSize[];
}): PlaceResult {
  return placeOlivette({ ...input, locking: false });
}
