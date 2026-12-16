import {
  DEFAULT_STRUNG_GAP_MM,
  OLIVETTE_CAPACITY_G,
  OLIVETTE_MAX_G,
  OLIVETTE_MIN_G,
  OLIVETTE_STEPS_G,
  createRig,
  depthBand,
  feetInchesToMm,
  metresToMm,
  resolveCapacity,
  validateRig,
  type BarbState,
  type DisplayUnit,
  type FieldIssue,
  type PatternId,
  type Rig,
  type RigDraft,
} from "../../engine/index.js";
import {
  findFloat,
  findHookPattern,
  findHooklengthLength,
  findHooklengthLine,
  findMainline,
} from "./library.js";

export type FloatEntry = "library" | "grams" | "rating";
export type LineEntry = "library" | "manual";
export type LengthEntry = "library" | "manual";
export type HookEntry = "library" | "manual";
export type DropperChoice = "" | "yes" | "no";

export interface RigForm {
  floatEntry: FloatEntry;
  floatId: string;
  capacityText: string;
  ratingText: string;
  mainlineEntry: LineEntry;
  mainlineId: string;
  mainlineDiameterText: string;
  hooklengthLengthEntry: LengthEntry;
  hooklengthLengthId: string;
  hooklengthFeet: string;
  hooklengthInches: string;
  hooklengthMetres: string;
  hooklineEntry: LineEntry;
  hooklineId: string;
  hooklineDiameterText: string;
  hookEntry: HookEntry;
  hookPatternId: string;
  hookPatternText: string;
  hookSizeText: string;
  barb: BarbState;
  /** Mainline depth: float to hooklength join. */
  depthFeet: string;
  depthInches: string;
  depthMetres: string;
  /** Swim depth: surface to bed. */
  swimFeet: string;
  swimInches: string;
  swimMetres: string;
  pattern: PatternId;
  dropperCountText: string;
  strungGapCustom: boolean;
  strungFeet: string;
  strungInches: string;
  strungMetres: string;
  olivetteGramsText: string;
  droppersBelowOlivette: DropperChoice;
  displayUnit: DisplayUnit;
  name: string;
  bait: string;
  venue: string;
}

export interface FormParse {
  ok: boolean;
  rig?: Rig;
  errors: FieldIssue[];
  warnings: FieldIssue[];
  needsOlivetteGrams: boolean;
  needsDropperChoice: boolean;
  capacityG: number | null;
  /** Total fishing length (mainline + hooklength). */
  depthMm: number | null;
  swimDepthMm: number | null;
  mainlineDepthMm: number | null;
}

export function emptyForm(unit: DisplayUnit = "ft-in"): RigForm {
  return {
    floatEntry: "library",
    floatId: "F11",
    capacityText: "0.40",
    ratingText: "4x14",
    mainlineEntry: "library",
    mainlineId: "L04",
    mainlineDiameterText: "0.16",
    hooklengthLengthEntry: "library",
    hooklengthLengthId: "N01",
    hooklengthFeet: "0",
    hooklengthInches: "4",
    hooklengthMetres: "0.102",
    hooklineEntry: "library",
    hooklineId: "K07",
    hooklineDiameterText: "0.14",
    hookEntry: "library",
    hookPatternId: "light-wide-gape",
    hookPatternText: "",
    hookSizeText: "16",
    barb: "barbless",
    depthFeet: "4",
    depthInches: "0",
    depthMetres: "1.22",
    swimFeet: "6",
    swimInches: "0",
    swimMetres: "1.83",
    pattern: "bulk-plus-droppers",
    dropperCountText: "2",
    strungGapCustom: false,
    strungFeet: "0",
    strungInches: "2",
    strungMetres: "0.051",
    olivetteGramsText: "",
    droppersBelowOlivette: "",
    displayUnit: unit,
    name: "",
    bait: "",
    venue: "",
  };
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberOrNaN(text: unknown): number {
  const value = asText(text);
  if (value.trim() === "") return Number.NaN;
  return Number(value);
}

export function parseLengthMm(
  unit: DisplayUnit,
  feet: string,
  inches: string,
  metres: string,
): number {
  if (unit === "m") return metresToMm(numberOrNaN(metres));
  return feetInchesToMm(numberOrNaN(feet) || 0, numberOrNaN(inches) || 0);
}

export function resolvedCapacity(form: RigForm): ReturnType<typeof resolveCapacity> {
  if (form.floatEntry === "library") {
    const item = findFloat(form.floatId);
    if (!item) return { status: "missing", message: "Pick a float from the starter list, or enter grams." };
    return resolveCapacity({ capacityG: item.capacityG, ...(item.olderRating ? { rating: item.olderRating } : {}) });
  }
  if (form.floatEntry === "rating") {
    const rating = asText(form.ratingText).trim();
    const grams = asText(form.capacityText).trim() === "" ? undefined : numberOrNaN(form.capacityText);
    return resolveCapacity({
      ...(grams !== undefined && Number.isFinite(grams) ? { capacityG: grams } : {}),
      ...(rating ? { rating } : {}),
    });
  }
  const grams = numberOrNaN(form.capacityText);
  return resolveCapacity({
    ...(Number.isFinite(grams) ? { capacityG: grams } : {}),
  });
}

function mainlineDiameter(form: RigForm): { source: "library" | "manual"; libraryId?: string; diameterMm: number; breakingStrainLb?: string } {
  if (form.mainlineEntry === "library") {
    const item = findMainline(form.mainlineId);
    return {
      source: "library",
      libraryId: form.mainlineId,
      diameterMm: item?.diameterMm ?? Number.NaN,
      ...(item?.breakingStrainLb ? { breakingStrainLb: item.breakingStrainLb } : {}),
    };
  }
  return { source: "manual", diameterMm: numberOrNaN(form.mainlineDiameterText) };
}

function hookline(form: RigForm): { source: "library" | "manual"; libraryId?: string; diameterMm: number; breakingStrainLb?: string } {
  if (form.hooklineEntry === "library") {
    const item = findHooklengthLine(form.hooklineId);
    return {
      source: "library",
      libraryId: form.hooklineId,
      diameterMm: item?.diameterMm ?? Number.NaN,
      ...(item?.breakingStrainLb ? { breakingStrainLb: item.breakingStrainLb } : {}),
    };
  }
  return { source: "manual", diameterMm: numberOrNaN(form.hooklineDiameterText) };
}

function hooklengthMm(form: RigForm): number {
  if (form.hooklengthLengthEntry === "library") {
    return findHooklengthLength(form.hooklengthLengthId)?.lengthMm ?? Number.NaN;
  }
  return parseLengthMm(form.displayUnit, form.hooklengthFeet, form.hooklengthInches, form.hooklengthMetres);
}

function olivetteGrams(form: RigForm): number | undefined {
  const value = numberOrNaN(form.olivetteGramsText);
  return Number.isFinite(value) ? value : undefined;
}

export function patternMayNeedOlivette(form: RigForm, capacityG: number | null, depthMm: number | null): boolean {
  if (form.pattern === "olivette" || form.pattern === "locking-shot") return true;
  if (capacityG === null || depthMm === null || !Number.isFinite(capacityG) || !Number.isFinite(depthMm)) return false;
  return depthBand(depthMm) === "deep" && capacityG >= OLIVETTE_CAPACITY_G;
}

export function parseForm(form: RigForm): FormParse {
  const errors: FieldIssue[] = [];
  const warnings: FieldIssue[] = [];
  const current = normalizeForm(form);
  const capacity = resolvedCapacity(current);
  let capacityG: number | null = null;
  if (capacity.status === "grams") capacityG = capacity.capacityG;
  else errors.push({ field: "float.capacityG", message: capacity.message });

  const mainlineDepth = parseLengthMm(current.displayUnit, current.depthFeet, current.depthInches, current.depthMetres);
  const swimDepthMm = parseLengthMm(current.displayUnit, current.swimFeet, current.swimInches, current.swimMetres);
  const lengthMm = hooklengthMm(current);
  const depthMm =
    Number.isFinite(mainlineDepth) && Number.isFinite(lengthMm) ? mainlineDepth + lengthMm : Number.NaN;
  const main = mainlineDiameter(current);
  const hookLine = hookline(current);
  const hookSize = numberOrNaN(current.hookSizeText);

  const floatSource = current.floatEntry === "library" ? "library" : "manual";
  const patternLabel =
    current.hookEntry === "library"
      ? findHookPattern(current.hookPatternId)?.label
      : asText(current.hookPatternText).trim() || undefined;

  const draft: RigDraft = {
    float: {
      source: floatSource,
      capacityG: capacityG ?? Number.NaN,
      ...(current.floatEntry === "library" ? { libraryId: current.floatId } : {}),
      ...(current.floatEntry === "library" && findFloat(current.floatId)?.label
        ? { shape: findFloat(current.floatId)!.label }
        : {}),
      ...(capacity.status === "grams" && capacity.rating ? { rating: capacity.rating } : {}),
      ...(current.floatEntry === "rating" &&
      asText(current.ratingText).trim() &&
      !(capacity.status === "grams" && capacity.rating)
        ? { rating: asText(current.ratingText).trim() }
        : {}),
    },
    mainline: main,
    hooklength: { lengthMm, line: hookLine },
    hook: {
      source: current.hookEntry,
      size: hookSize,
      barb: current.barb,
      ...(patternLabel ? { pattern: patternLabel } : {}),
      ...(current.hookEntry === "library" ? { libraryId: current.hookPatternId } : {}),
    },
    depthMm,
    swimDepthMm,
    pattern: current.pattern,
    displayUnit: current.displayUnit,
    ...(asText(current.name).trim() ? { name: asText(current.name).trim() } : {}),
  };

  const patternOptions: RigDraft["patternOptions"] = {};
  const dropperCount = numberOrNaN(current.dropperCountText);
  if (Number.isInteger(dropperCount) && dropperCount >= 1) patternOptions.dropperCount = dropperCount;
  if (current.pattern === "strung" && current.strungGapCustom) {
    patternOptions.strungGapMm = parseLengthMm(
      current.displayUnit,
      current.strungFeet,
      current.strungInches,
      current.strungMetres,
    );
  }
  if (current.droppersBelowOlivette === "yes") patternOptions.droppersBelowOlivette = true;
  if (current.droppersBelowOlivette === "no") patternOptions.droppersBelowOlivette = false;
  draft.patternOptions = patternOptions;

  const bait = asText(current.bait).trim();
  const venue = asText(current.venue).trim();
  if (bait || venue) {
    draft.notes = {
      ...(bait ? { bait } : {}),
      ...(venue ? { venue } : {}),
    };
  }

  const validation = validateRig(draft, { requirePattern: true });
  errors.push(...validation.errors);
  warnings.push(...validation.warnings);

  if (current.pattern === "bulk-plus-droppers" && !(Number.isInteger(dropperCount) && dropperCount >= 1)) {
    errors.push({ field: "patternOptions.dropperCount", message: "Enter a dropper count of at least 1." });
  }

  if (current.pattern === "strung" && current.strungGapCustom) {
    const gap = patternOptions.strungGapMm ?? Number.NaN;
    if (!(gap > 0)) errors.push({ field: "patternOptions.strungGapMm", message: "Strung gap must be greater than 0." });
  }

  const needsOlivetteGrams = patternMayNeedOlivette(current, capacityG, Number.isFinite(depthMm) ? depthMm : null);
  const grams = olivetteGrams(current);
  const typedOlivette = asText(current.olivetteGramsText).trim() !== "";
  if (typedOlivette && !(grams !== undefined && grams >= OLIVETTE_MIN_G && grams <= OLIVETTE_MAX_G)) {
    errors.push({
      field: "olivette",
      message: `Olivette grams must be from ${OLIVETTE_MIN_G} g to ${OLIVETTE_MAX_G} g.`,
    });
  }

  const budgetGuess =
    capacityG !== null && Number.isFinite(capacityG) ? capacityG - 0.02 : null;
  const locking = current.pattern === "locking-shot" ? 0.08 : 0;
  const remaining =
    budgetGuess !== null && grams !== undefined ? budgetGuess - grams - locking : null;
  const needsDropperChoice =
    (current.pattern === "olivette" || current.pattern === "locking-shot" || needsOlivetteGrams) &&
    remaining !== null &&
    remaining > 0;
  if (needsDropperChoice && current.droppersBelowOlivette === "") {
    errors.push({
      field: "patternOptions.droppersBelowOlivette",
      message: "Budget remains after the olivette. Choose whether droppers sit below it.",
    });
  }
  if (needsDropperChoice && current.droppersBelowOlivette === "yes" && !(Number.isInteger(dropperCount) && dropperCount >= 1)) {
    errors.push({ field: "patternOptions.dropperCount", message: "Droppers below an olivette need a dropper count of at least 1." });
  }

  const uniqueErrors = dedupe(errors);
  const ok = uniqueErrors.length === 0 && capacityG !== null;
  const mainlineDepthMm = Number.isFinite(mainlineDepth) ? mainlineDepth : null;
  const swimOut = Number.isFinite(swimDepthMm) ? swimDepthMm : null;
  const fishingOut = Number.isFinite(depthMm) ? depthMm : null;
  if (!ok) {
    return {
      ok: false,
      errors: uniqueErrors,
      warnings,
      needsOlivetteGrams,
      needsDropperChoice,
      capacityG,
      depthMm: fishingOut,
      swimDepthMm: swimOut,
      mainlineDepthMm,
    };
  }

  return {
    ok: true,
    rig: createRig(draft),
    errors: uniqueErrors,
    warnings,
    needsOlivetteGrams,
    needsDropperChoice,
    capacityG,
    depthMm: fishingOut,
    swimDepthMm: swimOut,
    mainlineDepthMm,
  };
}

function dedupe(issues: FieldIssue[]): FieldIssue[] {
  const seen = new Set<string>();
  const out: FieldIssue[] = [];
  for (const issue of issues) {
    const key = `${issue.field}:${issue.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(issue);
  }
  return out;
}

export function suggestOptionsFor(form: RigForm): { olivetteStepsG?: number[] } {
  const grams = olivetteGrams(form);
  if (grams !== undefined && grams >= OLIVETTE_MIN_G && grams <= OLIVETTE_MAX_G) {
    return { olivetteStepsG: [grams] };
  }
  return { olivetteStepsG: [...OLIVETTE_STEPS_G] };
}

export function defaultStrungGapMm(): number {
  return DEFAULT_STRUNG_GAP_MM;
}

/**
 * Fill missing form fields after a schema change (e.g. pre-v3 sessions without swim depth).
 * When a migrated rig is available, prefer rebuilding length fields from it.
 */
export function normalizeForm(form: Partial<RigForm> | RigForm, rig?: Rig | null): RigForm {
  const unit = form.displayUnit === "m" || form.displayUnit === "ft-in" ? form.displayUnit : "ft-in";
  const merged = { ...emptyForm(unit), ...form, displayUnit: unit };
  const missingSwim =
    form.swimFeet === undefined && form.swimInches === undefined && form.swimMetres === undefined;
  if (rig && missingSwim) return formFromRig(rig, merged);
  if (missingSwim) {
    // Pre-v3 forms stored total fishing length in depth*. Swim matches that total;
    // mainline is total minus hooklength when both parse.
    const totalFishing = parseLengthMm(merged.displayUnit, merged.depthFeet, merged.depthInches, merged.depthMetres);
    const hookMm = hooklengthMm(merged);
    merged.swimFeet = merged.depthFeet;
    merged.swimInches = merged.depthInches;
    merged.swimMetres = merged.depthMetres;
    if (Number.isFinite(totalFishing) && Number.isFinite(hookMm) && totalFishing > hookMm) {
      fillLengthFields(merged, "depth", totalFishing - hookMm);
    }
  }
  return merged;
}

export function formFromRig(rig: Rig, previous?: RigForm): RigForm {
  const form = { ...emptyForm(rig.displayUnit), ...(previous ?? {}) };
  form.displayUnit = rig.displayUnit;
  form.name = rig.name ?? "";
  form.bait = rig.notes?.bait ?? "";
  form.venue = rig.notes?.venue ?? "";
  form.pattern = rig.suggestedPattern ?? (rig.pattern === "edited" ? "bulk-plus-droppers" : rig.pattern);
  form.capacityText = String(rig.float.capacityG);
  form.ratingText = rig.float.rating ?? form.ratingText;
  form.floatEntry = rig.float.source === "library" && rig.float.libraryId ? "library" : rig.float.rating ? "rating" : "grams";
  if (rig.float.libraryId) form.floatId = rig.float.libraryId;
  form.mainlineEntry = rig.mainline.source;
  if (rig.mainline.libraryId) form.mainlineId = rig.mainline.libraryId;
  form.mainlineDiameterText = String(rig.mainline.diameterMm);
  form.hooklineEntry = rig.hooklength.line.source;
  if (rig.hooklength.line.libraryId) form.hooklineId = rig.hooklength.line.libraryId;
  form.hooklineDiameterText = String(rig.hooklength.line.diameterMm);
  form.hookEntry = rig.hook.source;
  form.hookSizeText = String(rig.hook.size);
  form.barb = rig.hook.barb;
  form.hookPatternText = rig.hook.pattern ?? "";
  if (rig.hook.libraryId) form.hookPatternId = rig.hook.libraryId;
  if (rig.patternOptions.dropperCount !== undefined) form.dropperCountText = String(rig.patternOptions.dropperCount);
  if (rig.patternOptions.strungGapMm !== undefined) {
    form.strungGapCustom = true;
  }
  if (rig.patternOptions.droppersBelowOlivette === true) form.droppersBelowOlivette = "yes";
  if (rig.patternOptions.droppersBelowOlivette === false) form.droppersBelowOlivette = "no";
  const olivette = rig.shot.find((item) => item.group === "olivette");
  if (olivette?.olivetteMarkingG !== undefined) form.olivetteGramsText = String(olivette.olivetteMarkingG);
  fillLengthFields(form, "depth", Math.max(0, rig.depthMm - rig.hooklength.lengthMm));
  fillLengthFields(form, "swim", rig.swimDepthMm);
  fillLengthFields(form, "hooklength", rig.hooklength.lengthMm);
  if (rig.patternOptions.strungGapMm !== undefined) fillLengthFields(form, "strung", rig.patternOptions.strungGapMm);
  return form;
}

function fillLengthFields(form: RigForm, which: "depth" | "swim" | "hooklength" | "strung", mm: number): void {
  const feetInches = (() => {
    const totalInches = mm / 25.4;
    let feet = Math.floor(totalInches / 12);
    let inches = Math.round((totalInches - feet * 12) * 10) / 10;
    if (inches >= 12) {
      feet += 1;
      inches = 0;
    }
    return { feet, inches };
  })();
  const metres = (mm / 1000).toString();
  if (which === "depth") {
    form.depthFeet = String(feetInches.feet);
    form.depthInches = String(feetInches.inches);
    form.depthMetres = metres;
  } else if (which === "swim") {
    form.swimFeet = String(feetInches.feet);
    form.swimInches = String(feetInches.inches);
    form.swimMetres = metres;
  } else if (which === "hooklength") {
    form.hooklengthFeet = String(feetInches.feet);
    form.hooklengthInches = String(feetInches.inches);
    form.hooklengthMetres = metres;
    form.hooklengthLengthEntry = "manual";
  } else {
    form.strungFeet = String(feetInches.feet);
    form.strungInches = String(feetInches.inches);
    form.strungMetres = metres;
  }
}
