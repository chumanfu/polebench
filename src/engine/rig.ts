import { DEFAULT_ALLOWANCE_G, SCHEMA_VERSION, SHOT_SCALE_ID } from "./constants.js";
import type { PatternId, Rig, RigDraft } from "./types.js";

export function createRig(draft: RigDraft): Rig {
  const pattern: Rig["pattern"] = draft.pattern ?? "bulk-plus-droppers";
  return {
    schemaVersion: SCHEMA_VERSION,
    ...(draft.name ? { name: draft.name } : {}),
    float: { ...draft.float },
    mainline: { ...draft.mainline },
    hooklength: {
      lengthMm: draft.hooklength.lengthMm,
      line: { ...draft.hooklength.line },
    },
    hook: { ...draft.hook },
    depthMm: draft.depthMm,
    swimDepthMm:
      draft.swimDepthMm !== undefined && Number.isFinite(draft.swimDepthMm)
        ? draft.swimDepthMm
        : draft.depthMm,
    pattern,
    ...(draft.pattern ? { suggestedPattern: draft.pattern } : { suggestedPattern: pattern as PatternId }),
    patternOptions: { ...(draft.patternOptions ?? {}) },
    shot: (draft.shot ?? []).map((item) => ({ ...item })),
    suggestedShot: (draft.shot ?? []).map((item) => ({ ...item })),
    manualOverride: false,
    allowanceG: draft.allowanceG ?? DEFAULT_ALLOWANCE_G,
    shotScaleId: SHOT_SCALE_ID,
    displayUnit: draft.displayUnit ?? "ft-in",
    ...(draft.notes ? { notes: { ...draft.notes } } : {}),
    ...(draft.createdAt ? { createdAt: draft.createdAt } : {}),
    ...(draft.updatedAt ? { updatedAt: draft.updatedAt } : {}),
  };
}
