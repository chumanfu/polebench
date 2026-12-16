/** Starting line-and-hook allowance. One fixed value until the validation set retunes it. */
export const DEFAULT_ALLOWANCE_G = 0.02;

/** Cocked when the load differs from rated capacity by this much or less, inclusive. */
export const COCKED_TOLERANCE_G = 0.01;

/** Manual float capacity ceiling. */
export const MANUAL_CAPACITY_MAX_G = 10;

/** Decided depth limits, using the specification's millimetre figures. */
export const DEPTH_MIN_MM = 152;
export const DEPTH_MAX_MM = 6096;

export const MM_PER_INCH = 25.4;
export const MM_PER_FOOT = 304.8;

export const INCH_MM = MM_PER_INCH;

/** Lowest dropper, and lowest strung shot, measured up from the hook. */
export const LOWEST_SHOT_MM = 4 * MM_PER_INCH;

/** Default strung gap when the angler does not set one. */
export const DEFAULT_STRUNG_GAP_MM = 2 * MM_PER_INCH;

/** Bulk or olivette anchor on deck and deep rigs, when the depth allows. */
export const BULK_ANCHOR_MM = 12 * MM_PER_INCH;

export const SHALLOW_DROPPER_GAP_MM = 4 * MM_PER_INCH;
export const DECK_DROPPER_GAP_MM = 5 * MM_PER_INCH;
export const SHALLOW_BULK_GAP_MM = 4 * MM_PER_INCH;

/**
 * Centre-to-centre step used when the pattern says shot touch.
 * Shot diameters are not in the library yet. 8 mm matches the illustrative
 * drawing gap in worked example 1 and keeps neighbouring centres distinct.
 */
export const TOUCH_GAP_MM = 8;

/** Nudge step for a move, in millimetres. The UI shows this in the current unit. */
export const NUDGE_MM = 5;

/** Olivette is the deep-bulk substitute from this capacity, inclusive. */
export const OLIVETTE_CAPACITY_G = 0.8;

/** Smallest commercial olivette gram marking the app accepts. */
export const OLIVETTE_MIN_G = 0.2;

/** Largest commercial olivette gram marking the app accepts. */
export const OLIVETTE_MAX_G = 12;

/**
 * Approved olivette gram steps from 0.2 g to 12 g.
 * Suggest picks the largest step at or under the remaining budget.
 */
export const OLIVETTE_STEPS_G = [
  0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0,
] as const;

/** Shallow letter-shot ban applies at or under this capacity. */
export const SHALLOW_LETTER_BAN_MAX_G = 0.3;

export const SHOT_SCALE_ID = "starter-library-chart-weights";

/**
 * Version 2 stores a manual shot override and the last suggested placement.
 * Version 3 adds swim depth, separate from fishing depth (float to hook).
 */
export const SCHEMA_VERSION = 3;

/** Drag and keyboard snap on a feet-and-inches rig. */
export const SNAP_INCH_MM = MM_PER_INCH / 4;

export const STARTING_POINT_NOTE =
  "These figures are a starting point. Finish the shooting in the water.";

export const DEPTH_SHALLOW_MAX_MM = 3 * MM_PER_FOOT;
export const DEPTH_DECK_MAX_MM = 6 * MM_PER_FOOT;
