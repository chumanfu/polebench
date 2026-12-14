import type { HookInput } from "../../engine/index.js";

export type HookShapeId =
  | "round-wide"
  | "pellet"
  | "fine-wide"
  | "long-fine"
  | "wide-strong"
  | "hair-eyed"
  | "swept"
  | "pole-special";

export type HookPoint = "inturned" | "straight" | "beaked" | "offset";
export type HookEnd = "spade" | "eye";
export type HookFinish = "ptfe" | "nickel";

export interface HookProfile {
  shape: HookShapeId;
  label: string;
  /** Shank length at size 16, in drawing units. */
  shank: number;
  /** Distance from shank to point, at size 16. */
  gape: number;
  /** How far the bend drops below the shank, at size 16. */
  bend: number;
  point: HookPoint;
  end: HookEnd;
  /** Eyed hooks: inline, in-turned, or out-turned eye. */
  eye: "inline" | "in" | "out";
  /** Wire thickness at size 16. */
  wire: number;
  finish: HookFinish;
  /** Short note shown beside the gallery strip. */
  note: string;
}

const SHAPES: Record<HookShapeId, HookProfile> = {
  "round-wide": {
    shape: "round-wide",
    label: "Round bend, wide gape",
    shank: 22,
    gape: 13,
    bend: 12,
    point: "inturned",
    end: "spade",
    eye: "inline",
    wire: 1.7,
    finish: "ptfe",
    note: "Guru Super LWG: round bend, wide gape, inturned Wasabi point. Spade for a whipped pole hooklength. PTFE, so the wire reads dark rather than bright bronze.",
  },
  pellet: {
    shape: "pellet",
    label: "Compact pellet hook",
    shank: 18,
    gape: 12,
    bend: 11,
    point: "beaked",
    end: "spade",
    eye: "inline",
    wire: 1.45,
    finish: "ptfe",
    note: "Guru F1 Pellet: strong but relatively fine wire, beaked point, oversized spade. Shorter than the long-shank silver hooks.",
  },
  "fine-wide": {
    shape: "fine-wide",
    label: "Fine wire, wide gape",
    shank: 20,
    gape: 14,
    bend: 12,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.25,
    finish: "ptfe",
    note: "Guru Fine Wide Gape: super-fine wire, wide gape, straight point, spade. One shop lists overall length about 9.9 mm at size 14, 8.7 mm at 16 and 7.1 mm at 20.",
  },
  "long-fine": {
    shape: "long-fine",
    label: "Long shank, fine wire",
    shank: 30,
    gape: 10,
    bend: 10,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.2,
    finish: "ptfe",
    note: "Guru F1 Maggot: thin wire, narrow gape, long shank, straight fine point, neat spade. The long shank is the clear difference from the pellet hook.",
  },
  "wide-strong": {
    shape: "wide-strong",
    label: "Wide gape, heavy wire",
    shank: 20,
    gape: 16,
    bend: 14,
    point: "beaked",
    end: "spade",
    eye: "inline",
    wire: 2.15,
    finish: "ptfe",
    note: "Guru Super XS Spade: forged heavy wire, wide round gape, beaked point, oversized spade. The margin and paste shapes in the library use this heavier hook.",
  },
  "hair-eyed": {
    shape: "hair-eyed",
    label: "Eyed hair-rig hook",
    shank: 20,
    gape: 14,
    bend: 13,
    point: "beaked",
    end: "eye",
    eye: "in",
    wire: 1.85,
    finish: "ptfe",
    note: "Guru Super MWG: eyed, in-turned eye, wide beaked gape, oversized eye. The library hair-or-band pattern uses this eyed shape.",
  },
  swept: {
    shape: "swept",
    label: "Swept shank, offset point",
    shank: 16,
    gape: 13,
    bend: 12,
    point: "offset",
    end: "eye",
    eye: "in",
    wire: 1.9,
    finish: "ptfe",
    note: "Guru QM1: short swept shank, beaked offset point, in-turned eye. A feeder and hair-rig hook, shown so the swept shape can be compared. The starter draft does not treat it as a pole staple.",
  },
  "pole-special": {
    shape: "pole-special",
    label: "Long shank, black nickel",
    shank: 32,
    gape: 11,
    bend: 11,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.3,
    finish: "nickel",
    note: "Guru Pole Special: fine wire, long shank, long point, spade, black nickel. Sold micro-barbed. Not the same pattern as Preston Natural N-40, which is also black nickel and wide gape.",
  },
};

const BY_LIBRARY_ID: Record<string, HookShapeId> = {
  "light-wide-gape": "round-wide",
  "fine-pellet": "pellet",
  "fine-silver": "long-fine",
  "strong-wide-gape": "wide-strong",
  margin: "wide-strong",
  paste: "wide-strong",
  hair: "hair-eyed",
};

export function hookShape(hook: Pick<HookInput, "libraryId" | "pattern">): HookProfile {
  const id = hook.libraryId;
  if (id && BY_LIBRARY_ID[id]) return SHAPES[BY_LIBRARY_ID[id]];
  const text = (hook.pattern ?? "").toLowerCase();
  if (text.includes("qm1") || text.includes("swept")) return SHAPES.swept;
  if (text.includes("mwg") || text.includes("hair") || text.includes("band")) return SHAPES["hair-eyed"];
  if (text.includes("xs") || text.includes("margin") || text.includes("paste") || text.includes("kaizen") || text.includes("strong")) {
    return SHAPES["wide-strong"];
  }
  if (text.includes("pole special") || text.includes("n-40") || text.includes("n40") || text.includes("nickel")) {
    return SHAPES["pole-special"];
  }
  if (text.includes("maggot") || text.includes("long")) return SHAPES["long-fine"];
  if (text.includes("fine wide") || text.includes("silver")) return SHAPES["fine-wide"];
  if (text.includes("pellet") || text.includes("f1")) return SHAPES.pellet;
  if (text.includes("lwg") || text.includes("wide")) return SHAPES["round-wide"];
  return SHAPES["round-wide"];
}

/**
 * UK size scale. Size 16 is 1. Each size step is 6 percent, so 12, 16 and 20
 * are clearly different. Clamped so a size 8 or 24 still fits the drawing.
 */
export function hookSizeScale(size: number): number {
  const clamped = Math.min(24, Math.max(8, size));
  return 1 + (16 - clamped) * 0.06;
}

export function hookExtent(profile: HookProfile, size: number): number {
  const scale = hookSizeScale(size);
  const end = 13;
  return (end + profile.shank + profile.bend + 2) * scale;
}

export function hookWire(profile: HookProfile, size: number): number {
  return Math.max(1.35, profile.wire * hookSizeScale(size));
}

export const GALLERY_HOOK_SHAPES: readonly HookProfile[] = [
  SHAPES["round-wide"],
  SHAPES.pellet,
  SHAPES["fine-wide"],
  SHAPES["long-fine"],
  SHAPES["wide-strong"],
  SHAPES["hair-eyed"],
  SHAPES.swept,
  SHAPES["pole-special"],
];

export function profileForShape(shape: HookShapeId): HookProfile {
  return SHAPES[shape];
}
