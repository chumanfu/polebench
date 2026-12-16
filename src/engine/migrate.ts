import { SCHEMA_VERSION } from "./constants.js";
import type { Rig, ShotItem } from "./types.js";

function cloneShot(item: ShotItem): ShotItem {
  return { ...item };
}

function asRig(value: unknown): (Partial<Rig> & Record<string, unknown>) | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Partial<Rig> & Record<string, unknown>;
}

/**
 * Bring a stored or shared rig up to the current schema.
 * Version 1 rigs keep their shot list. A later schema is refused.
 */
export function migrateRig(value: unknown): Rig | null {
  const row = asRig(value);
  if (!row) return null;
  const version = typeof row.schemaVersion === "number" ? row.schemaVersion : 1;
  if (!Number.isFinite(version) || version > SCHEMA_VERSION) return null;
  if (!row.float || !row.mainline || !row.hooklength || !row.hook || !Array.isArray(row.shot)) return null;

  const shot = row.shot.map((item) => cloneShot(item as ShotItem));
  const suggested = Array.isArray(row.suggestedShot)
    ? row.suggestedShot.map((item) => cloneShot(item as ShotItem))
    : version < 2
      ? []
      : shot.map(cloneShot);
  const manualOverride =
    version < 2 ? row.pattern === "edited" : Boolean(row.manualOverride);

  const depthMm = typeof row.depthMm === "number" && Number.isFinite(row.depthMm) ? row.depthMm : Number.NaN;
  const swimDepthMm =
    typeof row.swimDepthMm === "number" && Number.isFinite(row.swimDepthMm) ? row.swimDepthMm : depthMm;

  return {
    ...(row as Rig),
    schemaVersion: SCHEMA_VERSION,
    depthMm,
    swimDepthMm,
    shot,
    suggestedShot: suggested,
    manualOverride,
    patternOptions: { ...(row.patternOptions ?? {}) },
    float: { ...row.float },
    mainline: { ...row.mainline },
    hooklength: { lengthMm: row.hooklength.lengthMm, line: { ...row.hooklength.line } },
    hook: { ...row.hook },
    ...(row.notes ? { notes: { ...row.notes } } : {}),
  };
}

export function cloneRigRecord(rig: Rig): Rig {
  return {
    ...rig,
    float: { ...rig.float },
    mainline: { ...rig.mainline },
    hooklength: { ...rig.hooklength, line: { ...rig.hooklength.line } },
    hook: { ...rig.hook },
    patternOptions: { ...rig.patternOptions },
    shot: rig.shot.map(cloneShot),
    suggestedShot: (rig.suggestedShot ?? []).map(cloneShot),
    ...(rig.notes ? { notes: { ...rig.notes } } : {}),
  };
}
