import { createRig, type Rig, type RigDraft } from "../src/engine/index.js";
import { feetInchesToMm, inchesToMm } from "../src/engine/units.js";

export function draft(overrides: Partial<RigDraft> = {}): RigDraft {
  return {
    float: { source: "manual", capacityG: 0.4 },
    mainline: { source: "manual", diameterMm: 0.16 },
    hooklength: {
      lengthMm: inchesToMm(4),
      line: { source: "manual", diameterMm: 0.14 },
    },
    hook: { source: "manual", size: 16, barb: "barbless", pattern: "wide gape" },
    depthMm: feetInchesToMm(4, 6),
    pattern: "bulk-plus-droppers",
    patternOptions: { dropperCount: 2 },
    ...overrides,
  };
}

export function rig(overrides: Partial<RigDraft> = {}): Rig {
  return createRig(draft(overrides));
}
