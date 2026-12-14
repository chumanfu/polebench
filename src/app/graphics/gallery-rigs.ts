import {
  applySuggestion,
  createRig,
  feetInchesToMm,
  inchesToMm,
  suggest,
  type Rig,
  type RigDraft,
} from "../../engine/index.js";

export interface GalleryRig {
  id: string;
  title: string;
  note: string;
  rig: Rig;
}

function base(overrides: Partial<RigDraft>): Rig {
  return createRig({
    float: { source: "library", libraryId: "F11", capacityG: 0.4, shape: "Slim or pencil float", stem: "carbon" },
    mainline: { source: "manual", diameterMm: 0.16 },
    hooklength: { lengthMm: inchesToMm(6), line: { source: "manual", diameterMm: 0.12 } },
    hook: { source: "manual", size: 16, barb: "barbless", pattern: "wide gape" },
    depthMm: feetInchesToMm(4, 6),
    pattern: "bulk-plus-droppers",
    patternOptions: { dropperCount: 2 },
    displayUnit: "ft-in",
    ...overrides,
  });
}

function suggested(rig: Rig, olivetteStepsG?: number[]): Rig {
  const suggestion = suggest(rig, olivetteStepsG ? { olivetteStepsG } : undefined);
  if (!suggestion.ok) {
    throw new Error(`Gallery rig ${rig.name ?? "unnamed"} did not suggest: ${suggestion.errors.map((item) => item.message).join("; ")}`);
  }
  return applySuggestion(rig, suggestion);
}

function named(rig: Rig, name: string): Rig {
  return { ...rig, name };
}

export function galleryRigs(): GalleryRig[] {
  const slim = suggested(
    named(
      base({
        name: "Slim F1 deck",
        float: { source: "library", libraryId: "F11", capacityG: 0.4, shape: "Slim or pencil float", stem: "carbon" },
        depthMm: feetInchesToMm(4, 6),
        pattern: "bulk-plus-droppers",
        patternOptions: { dropperCount: 2 },
      }),
      "Slim F1 deck",
    ),
  );

  const carp = suggested(
    named(
      base({
        name: "Carp pellet olivette",
        float: { source: "library", libraryId: "F21", capacityG: 1, shape: "Diamond or long carp body", stem: "wire", rating: "4x20" },
        depthMm: feetInchesToMm(8, 0),
        hooklength: { lengthMm: inchesToMm(8), line: { source: "manual", diameterMm: 0.14 } },
        hook: { source: "manual", size: 14, barb: "barbless", pattern: "pellet" },
        pattern: "locking-shot",
        patternOptions: { droppersBelowOlivette: true, dropperCount: 2 },
      }),
      "Carp pellet olivette",
    ),
    [0.8],
  );

  const roach = suggested(
    named(
      base({
        name: "Roach shallow strung",
        float: { source: "library", libraryId: "F28", capacityG: 0.2, shape: "Fine silver slim", stem: "carbon", rating: "4x12" },
        depthMm: feetInchesToMm(2, 0),
        hooklength: { lengthMm: inchesToMm(4), line: { source: "manual", diameterMm: 0.1 } },
        hook: { source: "manual", size: 20, barb: "barbless", pattern: "fine silver" },
        pattern: "strung",
        patternOptions: { strungGapMm: inchesToMm(2) },
      }),
      "Roach shallow strung",
    ),
  );

  const stubby = suggested(
    named(
      base({
        name: "Stubby bulk only",
        float: { source: "library", libraryId: "F07", capacityG: 0.5, shape: "Short round or rugby float", stem: "glass", rating: "4x16" },
        depthMm: feetInchesToMm(3, 6),
        pattern: "bulk-only",
        patternOptions: {},
      }),
      "Stubby bulk only",
    ),
  );

  const olivette = suggested(
    named(
      base({
        name: "Olivette with droppers",
        float: { source: "library", libraryId: "F23", capacityG: 1.5, shape: "Diamond or long carp body", stem: "wire", rating: "6x20" },
        depthMm: feetInchesToMm(10, 0),
        pattern: "olivette",
        patternOptions: { droppersBelowOlivette: true, dropperCount: 2 },
      }),
      "Olivette with droppers",
    ),
    [1.2],
  );

  const crowdedBase = base({
    name: "Crowded droppers",
    float: { source: "library", libraryId: "F16", capacityG: 0.75, shape: "Rugby or round body", stem: "wire", rating: "4x18" },
    depthMm: feetInchesToMm(6, 0),
    pattern: "bulk-plus-droppers",
    patternOptions: { dropperCount: 3 },
  });
  const crowdedSuggested = suggested(named(crowdedBase, "Crowded droppers"));
  const crowded: Rig = {
    ...crowdedSuggested,
    shot: [
      ...crowdedSuggested.shot,
      {
        id: "extra-1",
        size: "No. 11",
        weightG: 0.03,
        positionMm: inchesToMm(9),
        group: "dropper",
      },
      {
        id: "extra-2",
        size: "No. 12",
        weightG: 0.02,
        positionMm: inchesToMm(7),
        group: "dropper",
      },
      {
        id: "extra-3",
        size: "No. 11",
        weightG: 0.03,
        positionMm: inchesToMm(5.2),
        group: "dropper",
      },
    ],
  };

  const shallow = suggested(
    named(
      base({
        name: "Shallow dibber",
        float: { source: "library", libraryId: "F02", capacityG: 0.2, shape: "Dibber", stem: "wire", rating: "4x12" },
        depthMm: feetInchesToMm(1, 6),
        hooklength: { lengthMm: inchesToMm(4), line: { source: "manual", diameterMm: 0.12 } },
        pattern: "bulk-plus-droppers",
        patternOptions: { dropperCount: 1 },
      }),
      "Shallow dibber",
    ),
  );

  const high = {
    ...slim,
    name: "Sitting high",
    shot: slim.shot.slice(0, Math.max(1, slim.shot.length - 2)),
  };

  return [
    { id: "slim-f1", title: "Slim F1, deck, bulk and droppers", note: "Cocked slim float with a long orange bristle.", rig: slim },
    { id: "carp", title: "Carp pellet, deep, olivette and locking shot", note: "Heavier diamond body, wire stem, olivette locked with No. 10.", rig: carp },
    { id: "roach", title: "Roach, shallow, strung shot", note: "Lime bristle and spaced strung shot.", rig: roach },
    { id: "stubby", title: "Stubby, bulk only", note: "Short round body and one touching bulk.", rig: stubby },
    { id: "olivette", title: "Olivette rig with droppers", note: "Barrel olivette and droppers below.", rig: olivette },
    { id: "crowded", title: "Crowded rig, six or more shot", note: "Labels stay in a column and do not overlap.", rig: crowded },
    { id: "shallow", title: "Shallow dibber", note: "Short depth, fat tip, short stem.", rig: shallow },
    { id: "high", title: "Sitting high", note: "Shot removed, so more of the float shows.", rig: high },
  ];
}
