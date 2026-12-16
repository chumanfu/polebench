export {
  BULK_ANCHOR_MM,
  COCKED_TOLERANCE_G,
  DEFAULT_ALLOWANCE_G,
  DEFAULT_STRUNG_GAP_MM,
  DEPTH_MAX_MM,
  DEPTH_MIN_MM,
  LOWEST_SHOT_MM,
  MANUAL_CAPACITY_MAX_G,
  NUDGE_MM,
  OLIVETTE_CAPACITY_G,
  OLIVETTE_MAX_G,
  OLIVETTE_MIN_G,
  OLIVETTE_STEPS_G,
  SCHEMA_VERSION,
  SNAP_INCH_MM,
  SHOT_SCALE_ID,
  STARTING_POINT_NOTE,
  TOUCH_GAP_MM,
} from "./constants.js";

export type {
  AdjustmentResult,
  BarbState,
  BuoyancyResult,
  DepthBand,
  DisplayUnit,
  FieldIssue,
  FloatInput,
  HookInput,
  HooklengthInput,
  LineInput,
  PatternId,
  PatternName,
  PatternOptions,
  PresentationState,
  Rig,
  RigDraft,
  RigNotes,
  ScoreResult,
  ShotGroup,
  ShotItem,
  SuggestionFlag,
  SuggestionResult,
  ValidationResult,
  ValueSource,
  Verdict,
} from "./types.js";

export {
  CHART_SIZES,
  CHART_WEIGHTS_G,
  SHOT_SIZES,
  SHOT_WEIGHTS_G,
  isShotSize,
  shotWeightG,
  type ChartSize,
  type ShotSize,
} from "./shot-scale.js";

export { displayGrams, roundGrams, sumGrams } from "./grams.js";
export {
  depthBand,
  feetInchesToMm,
  inchesToMm,
  mainlineDepthMm,
  metresToMm,
  mmToFeetInches,
  mmToMetres,
} from "./units.js";
export { RATING_GRAMS, normaliseRating, resolveCapacity } from "./ratings.js";
export { checkBuoyancy, shotTotalG } from "./buoyancy.js";
export { validateRig, positionOnLine } from "./validate.js";
export { createRig } from "./rig.js";
export { cloneRigRecord, migrateRig } from "./migrate.js";
export {
  MIN_DRAG_GAP_MM,
  constrainShotPosition,
  nudgeConstrained,
  proposeNewShotPosition,
  snapPositionMm,
  snapStepMm,
  type PlaceProposal,
  type ShotPlaceLimits,
} from "./shot-edit.js";
export { applySuggestion, budgetFor, suggest, type SuggestOptions } from "./suggest.js";
export {
  addShot,
  buoyancyOf,
  changeCapacity,
  changeDepth,
  changeHook,
  changeHooklength,
  changeMainlineDiameter,
  changeSwimDepth,
  changeShotSize,
  moveShot,
  removeShot,
  restoreSuggestedPlacement,
} from "./adjust.js";
export {
  chartStepWeightsG,
  normalisePattern,
  scoreSuggestion,
  sizeStepsForDifference,
} from "./score.js";
export { csvRecords, parseCsv } from "./csv.js";
export {
  recordedGroups,
  recordedTotalG,
  scoreValidationCsv,
  type HarnessOptions,
  type HarnessReport,
  type ValidationRowResult,
} from "./harness.js";
export { BULK_SIZES, DROPPER_SIZES } from "./bands.js";
