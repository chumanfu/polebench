import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, applySuggestion, createRig, migrateRig, suggest } from "../src/engine/index.js";
import { draft } from "./helpers.js";

function suggested() {
  const rig = createRig(draft({ name: "Deck" }));
  return applySuggestion(rig, suggest(rig));
}

describe("schema migration", () => {
  it("writes schema version 2 with a suggested snapshot", () => {
    const rig = suggested();
    expect(rig.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(2);
    expect(rig.manualOverride).toBe(false);
    expect(rig.suggestedShot?.length).toBe(rig.shot.length);
  });

  it("migrates a version-1 rig and keeps its shot snapshot", () => {
    const current = suggested();
    const legacy = {
      ...current,
      schemaVersion: 1,
      pattern: "edited" as const,
    };
    delete (legacy as { suggestedShot?: unknown }).suggestedShot;
    delete (legacy as { manualOverride?: unknown }).manualOverride;
    const migrated = migrateRig(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated?.schemaVersion).toBe(2);
    expect(migrated?.manualOverride).toBe(true);
    expect(migrated?.suggestedShot).toEqual([]);
    expect(migrated?.shot.map((item) => [item.id, item.positionMm, item.weightG])).toEqual(
      current.shot.map((item) => [item.id, item.positionMm, item.weightG]),
    );
    expect(migrated?.allowanceG).toBe(current.allowanceG);
    expect(migrated?.shotScaleId).toBe(current.shotScaleId);
  });

  it("refuses a newer schema", () => {
    const current = suggested();
    expect(migrateRig({ ...current, schemaVersion: 3 })).toBeNull();
  });
});
