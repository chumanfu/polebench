import { createRig } from "./rig.js";
import { csvRecords } from "./csv.js";
import { fromMg, toMg } from "./grams.js";
import { CHART_WEIGHTS_G, isShotSize, type ChartSize, type ShotSize } from "./shot-scale.js";
import { normalisePattern, scoreSuggestion } from "./score.js";
import { applySuggestion, suggest, type SuggestOptions } from "./suggest.js";
import type { PatternId, Rig, ScoreResult, Verdict } from "./types.js";
import { feetInchesToMm, inchesToMm } from "./units.js";

export interface ValidationShotGroup {
  sizeLabel: string;
  count: number;
  distanceFromHookIn: number;
  weightG: number;
}

export interface ValidationRowResult {
  rigId: string;
  recordStatus: string;
  countsTowardPass: boolean;
  recordedPattern: string;
  suggestedPattern: PatternId | null;
  recordedTotalG: number;
  suggestedTotalG: number;
  score: ScoreResult;
  notes: string[];
}

export interface HarnessReport {
  rows: ValidationRowResult[];
  counting: number;
  matchOrNear: number;
  passRate: number | null;
  passMarkMet: boolean | null;
  passTarget: number;
}

export interface HarnessOptions extends SuggestOptions {
  passTarget?: number;
}

function num(record: Record<string, string>, key: string): number {
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : Number.NaN;
}

function parseSizeLabel(label: string): { weightG: number; shotSize?: ShotSize; olivette: boolean } | null {
  const trimmed = label.trim();
  if (!trimmed) return null;
  const olivette = /^olivette\s+([0-9]*\.?[0-9]+)\s*g$/i.exec(trimmed);
  if (olivette?.[1]) {
    return { weightG: Number(olivette[1]), olivette: true };
  }
  const normalised = trimmed.replace(/^no\.?\s*/i, "No. ");
  if (isShotSize(normalised)) {
    return { weightG: CHART_WEIGHTS_G[normalised as ChartSize] ?? 0, shotSize: normalised, olivette: false };
  }
  if (normalised in CHART_WEIGHTS_G) {
    return { weightG: CHART_WEIGHTS_G[normalised as ChartSize], olivette: false };
  }
  const letter = trimmed.toUpperCase();
  if (letter === "SSG" || letter === "AAA" || letter === "BB") {
    return { weightG: CHART_WEIGHTS_G[letter], shotSize: letter, olivette: false };
  }
  return null;
}

export function recordedGroups(record: Record<string, string>): ValidationShotGroup[] {
  const groups: ValidationShotGroup[] = [];
  for (let n = 1; n <= 6; n += 1) {
    const label = record[`shot_${n}_size`] ?? "";
    if (!label.trim()) continue;
    const parsed = parseSizeLabel(label);
    const count = num(record, `shot_${n}_count`);
    const distance = num(record, `shot_${n}_distance_from_hook_in`);
    if (!parsed || !Number.isFinite(count) || count <= 0) continue;
    groups.push({
      sizeLabel: label.trim(),
      count,
      distanceFromHookIn: Number.isFinite(distance) ? distance : 0,
      weightG: parsed.weightG,
    });
  }
  return groups;
}

export function recordedTotalG(groups: readonly ValidationShotGroup[]): number {
  let mg = 0;
  for (const group of groups) mg += toMg(group.weightG) * group.count;
  return fromMg(mg);
}

function inferOptions(pattern: PatternId, groups: ValidationShotGroup[]): {
  dropperCount?: number;
  droppersBelowOlivette?: boolean;
} {
  if (pattern === "bulk-plus-droppers") {
    if (groups.length <= 1) return { dropperCount: 1 };
    const droppers = groups.slice(0, -1).reduce((sum, group) => sum + group.count, 0);
    return { dropperCount: Math.max(1, droppers) };
  }
  if (pattern === "olivette" || pattern === "locking-shot") {
    const below = groups.filter((group) => !/^olivette\b/i.test(group.sizeLabel));
    const locking = pattern === "locking-shot" ? 2 : 0;
    const dropperShots = Math.max(0, below.reduce((sum, group) => sum + group.count, 0) - locking);
    if (dropperShots > 0) return { droppersBelowOlivette: true, dropperCount: dropperShots };
    return { droppersBelowOlivette: false };
  }
  return {};
}

function rigFromRecord(record: Record<string, string>, pattern: PatternId): Rig {
  const depthMm = feetInchesToMm(num(record, "depth_ft") || 0, num(record, "depth_in") || 0);
  const groups = recordedGroups(record);
  const inferred = inferOptions(pattern, groups);
  const barbRaw = (record.hook_barb ?? "").trim().toLowerCase();
  const barb = barbRaw === "barbed" || barbRaw === "barbless" ? barbRaw : "not-stated";
  return createRig({
    float: {
      source: "manual",
      capacityG: num(record, "float_capacity_g"),
      ...(record.float_marking_as_printed ? { rating: record.float_marking_as_printed } : {}),
      ...(record.float_description ? { shape: record.float_description } : {}),
    },
    mainline: { source: "manual", diameterMm: num(record, "mainline_mm") },
    hooklength: {
      lengthMm: inchesToMm(num(record, "hooklength_length_in")),
      line: { source: "manual", diameterMm: num(record, "hooklength_mm") },
    },
    hook: {
      source: "manual",
      ...(record.hook_pattern ? { pattern: record.hook_pattern } : {}),
      size: num(record, "hook_size"),
      barb,
    },
    depthMm,
    pattern,
    patternOptions: inferred,
  });
}

export function scoreValidationCsv(text: string, options: HarnessOptions = {}): HarnessReport {
  const passTarget = options.passTarget ?? 0.8;
  const records = csvRecords(text);
  const rows: ValidationRowResult[] = [];

  for (const record of records) {
    const rigId = record.rig_id ?? "";
    const recordStatus = (record.record_status ?? "").trim();
    const recordedPattern = record.shotting_pattern ?? "";
    const groups = recordedGroups(record);
    const total = recordedTotalG(groups);
    const notes: string[] = [];
    const pattern = normalisePattern(recordedPattern);
    const countsTowardPass = recordStatus === "counting";

    if (!pattern) {
      rows.push({
        rigId,
        recordStatus,
        countsTowardPass,
        recordedPattern,
        suggestedPattern: null,
        recordedTotalG: total,
        suggestedTotalG: 0,
        score: scoreSuggestion({
          recordedPattern,
          suggestedPattern: null,
          recordedTotalG: total,
          suggestedTotalG: 0,
        }),
        notes: ["Pattern on the row is not one of the five app patterns."],
      });
      continue;
    }

    const rig = rigFromRecord(record, pattern);
    const suggestion = suggest(rig, options);
    const olivetteBlocked = suggestion.flags.some((flag) => flag.code === "olivette-steps-unavailable");
    const unscoredReason = olivetteBlocked
      ? "Olivette or locking-shot rows are scored only after the library olivette steps are corrected."
      : !suggestion.ok
        ? suggestion.errors[0]?.message ?? "The engine did not produce a suggestion."
        : undefined;

    if (pattern === "bulk-plus-droppers") {
      notes.push(
        `Dropper count was inferred as ${rig.patternOptions.dropperCount ?? 1} from the recorded groups, because the template has no dropper-count column.`,
      );
    }

    const score = scoreSuggestion({
      recordedPattern,
      suggestedPattern: suggestion.pattern,
      recordedTotalG: total,
      suggestedTotalG: suggestion.shotTotalG,
      ...(unscoredReason ? { unscoredReason } : {}),
    });

    rows.push({
      rigId,
      recordStatus,
      countsTowardPass,
      recordedPattern,
      suggestedPattern: suggestion.pattern,
      recordedTotalG: total,
      suggestedTotalG: suggestion.shotTotalG,
      score,
      notes,
    });
  }

  const countingRows = rows.filter((row) => row.countsTowardPass && row.score.verdict !== "unscored");
  const matchOrNear = countingRows.filter(
    (row) => row.score.verdict === "match" || row.score.verdict === "near-match",
  ).length;
  const counting = countingRows.length;
  const passRate = counting === 0 ? null : matchOrNear / counting;
  return {
    rows,
    counting,
    matchOrNear,
    passRate,
    passMarkMet: passRate === null ? null : passRate >= passTarget,
    passTarget,
  };
}

export function verdicts(report: HarnessReport): Verdict[] {
  return report.rows.map((row) => row.score.verdict);
}

/** Kept so a caller can apply a suggestion without importing the suggest module. */
export { applySuggestion };
