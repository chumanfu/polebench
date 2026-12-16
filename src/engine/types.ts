import type { ShotSize } from "./shot-scale.js";

export type DepthBand = "shallow" | "deck" | "deep";

export type PatternId =
  | "bulk-plus-droppers"
  | "bulk-only"
  | "strung"
  | "olivette"
  | "locking-shot";

export type PatternName = PatternId | "edited";

export type ShotGroup =
  | "bulk"
  | "dropper"
  | "strung"
  | "locking"
  | "olivette";

export type PresentationState = "cocked" | "sitting-high" | "sitting-low";

export type DisplayUnit = "ft-in" | "m";

export type ValueSource = "library" | "manual";

export type BarbState = "barbless" | "barbed" | "not-stated";

export interface FloatInput {
  source: ValueSource;
  /** Stable library id, such as F14. Absent on a manual float. */
  libraryId?: string;
  /** Rated capacity in grams. Required to suggest shot. */
  capacityG: number;
  /** 4x-style marking, when the float or the angler uses one. */
  rating?: string;
  shape?: string;
  stem?: string;
}

export interface LineInput {
  source: ValueSource;
  libraryId?: string;
  diameterMm: number;
  /** Optional display text from the library. The engine does not use pounds. */
  breakingStrainLb?: string;
}

export interface HooklengthInput {
  lengthMm: number;
  line: LineInput;
}

export interface HookInput {
  source: ValueSource;
  libraryId?: string;
  /** Required for a library hook. Optional for a manual hook. */
  pattern?: string;
  /** UK size. A higher number is a smaller hook. */
  size: number;
  barb: BarbState;
}

export interface RigNotes {
  bait?: string;
  venue?: string;
}

export interface PatternOptions {
  /** Required for bulk plus droppers. At least 1. */
  dropperCount?: number;
  /** Strung gap. Absent means the 2 in default. */
  strungGapMm?: number;
  /**
   * When an olivette or locking-shot rig leaves budget, the angler chooses
   * whether droppers sit below. Absent means the choice has not been made.
   */
  droppersBelowOlivette?: boolean;
}

export interface ShotItem {
  id: string;
  /** Standard size. Absent on an olivette, which is stored by gram marking. */
  size?: ShotSize;
  /** Printed gram marking. Set only for an olivette. */
  olivetteMarkingG?: number;
  weightG: number;
  /** Distance up the line from the hook, in millimetres. */
  positionMm: number;
  group: ShotGroup;
}

export interface Rig {
  schemaVersion: number;
  name?: string;
  float: FloatInput;
  mainline: LineInput;
  hooklength: HooklengthInput;
  hook: HookInput;
  /**
   * Total fishing length, float to hook, in millimetres.
   * Equals mainline depth (float to join) plus hooklength.
   */
  depthMm: number;
  /**
   * Swim depth, water surface to bed, in millimetres.
   * Independent of fishing length; may be deeper when fishing up in the water.
   */
  swimDepthMm: number;
  pattern: PatternName;
  /** Pattern the current suggestion was built for, before any edit. */
  suggestedPattern?: PatternId;
  patternOptions: PatternOptions;
  shot: ShotItem[];
  /**
   * Last engine placement. Reset restores this list. Empty on a migrated
   * version-1 rig until the angler asks to suggest again or reset re-runs the engine.
   */
  suggestedShot?: ShotItem[];
  /** True after a shot edit that overrides the engine placement. */
  manualOverride?: boolean;
  allowanceG: number;
  shotScaleId: string;
  displayUnit: DisplayUnit;
  notes?: RigNotes;
  createdAt?: string;
  updatedAt?: string;
}

export interface RigDraft {
  name?: string;
  float: FloatInput;
  mainline: LineInput;
  hooklength: HooklengthInput;
  hook: HookInput;
  depthMm: number;
  /** Absent means the swim matches the fishing depth (on the deck). */
  swimDepthMm?: number;
  pattern?: PatternId;
  patternOptions?: PatternOptions;
  shot?: ShotItem[];
  allowanceG?: number;
  displayUnit?: DisplayUnit;
  notes?: RigNotes;
  createdAt?: string;
  updatedAt?: string;
}

export interface FieldIssue {
  field: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: FieldIssue[];
  warnings: FieldIssue[];
}

export interface BuoyancyResult {
  shotTotalG: number;
  allowanceG: number;
  loadG: number;
  capacityG: number;
  differenceG: number;
  state: PresentationState;
  /** Grams the load is short of capacity. 0 unless sitting high. */
  gramsShortG: number;
  /** Grams the load is over capacity. 0 unless sitting low. */
  gramsOverG: number;
}

export interface SuggestionFlag {
  code:
    | "spacing-compressed"
    | "placed-as-close-as-depth-allows"
    | "bulk-placed-as-olivette"
    | "olivette-steps-unavailable"
    | "dropper-choice-required"
    | "budget-too-small"
    | "no-pattern"
    | "capacity-missing";
  message: string;
}

export interface SuggestionResult {
  ok: boolean;
  pattern: PatternId | null;
  shot: ShotItem[];
  capacityG: number;
  allowanceG: number;
  budgetG: number;
  shotTotalG: number;
  remainderG: number;
  buoyancy: BuoyancyResult | null;
  flags: SuggestionFlag[];
  errors: FieldIssue[];
  warnings: FieldIssue[];
  note: string;
  rating?: string;
}

export interface AdjustmentResult {
  ok: boolean;
  rig: Rig;
  buoyancy: BuoyancyResult;
  errors: FieldIssue[];
}

export type Verdict = "match" | "near-match" | "miss" | "unscored";

export interface ScoreResult {
  verdict: Verdict;
  patternMatch: boolean;
  gramDifferenceG: number;
  sizeSteps: number;
  reason: string;
}
