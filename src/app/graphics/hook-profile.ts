import type { HookInput } from "../../engine/index.js";

export type HookShapeId =
  | "round-wide"
  | "pellet"
  | "fine-wide"
  | "long-fine"
  | "wide-strong"
  | "margin"
  | "paste"
  | "hair-eyed"
  | "swept"
  | "pole-special";

export type HookPoint = "inturned" | "straight" | "beaked" | "offset";
export type HookEnd = "spade" | "eye";
export type HookFinish = "bronze" | "grey";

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
    label: "LWG Spade",
    shank: 22,
    gape: 16,
    bend: 13,
    point: "inturned",
    end: "spade",
    eye: "inline",
    wire: 1.7,
    finish: "bronze",
    note: "Reference photo: LWG and LWG Spade. Round bend, wide open gape, point rising as a nearly straight arm with a short slightly in-turned tip. Spade for a whipped pole hooklength. Warm bronze.",
  },
  pellet: {
    shape: "pellet",
    label: "Pellet Waggler",
    shank: 15,
    gape: 18,
    bend: 13,
    point: "beaked",
    end: "spade",
    eye: "inline",
    wire: 1.7,
    finish: "bronze",
    note: "Reference photo: Pellet Waggler. The photo hook is eyed. The library pellet hook is drawn with a spade for a pole hooklength, with a short shank and a round open gape. Warm bronze.",
  },
  "fine-wide": {
    shape: "fine-wide",
    label: "Fine wire, wide gape",
    shank: 20,
    gape: 17,
    bend: 12,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.15,
    finish: "bronze",
    note: "Fine wide gape, drawn with the photo’s round bend and straight rising point. Super-fine wire, spade. One shop lists overall length about 9.9 mm at size 14, 8.7 mm at 16 and 7.1 mm at 20.",
  },
  "long-fine": {
    shape: "long-fine",
    label: "Long shank, fine wire",
    shank: 36,
    gape: 11,
    bend: 9,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.1,
    finish: "bronze",
    note: "Long fine shank, narrower gape than the wide-gape hooks. The point still rises straight from a round bend, with the taper only at the tip. Warm bronze.",
  },
  "wide-strong": {
    shape: "wide-strong",
    label: "X-Strong",
    shank: 20,
    gape: 19,
    bend: 14,
    point: "beaked",
    end: "spade",
    eye: "inline",
    wire: 2.35,
    finish: "bronze",
    note: "Reference photo: X-Strong. Drawn with a spade, a wide open gape, round bend, and heavy wire. Warm bronze.",
  },
  margin: {
    shape: "margin",
    label: "Margin",
    shank: 17,
    gape: 22,
    bend: 15,
    point: "beaked",
    end: "spade",
    eye: "inline",
    wire: 2.7,
    finish: "bronze",
    note: "Extra-strong margin hook. Short heavy shank and a wider gape than the strong wide-gape hook. Warm bronze, spade.",
  },
  paste: {
    shape: "paste",
    label: "Paste",
    shank: 13,
    gape: 21,
    bend: 14,
    point: "inturned",
    end: "spade",
    eye: "inline",
    wire: 2.45,
    finish: "bronze",
    note: "Paste hook. Very short shank, wide gape, and an in-turned point so paste stays on the hook. Warm bronze, spade.",
  },
  "hair-eyed": {
    shape: "hair-eyed",
    label: "Eyed hair-rig hook",
    shank: 20,
    gape: 16,
    bend: 13,
    point: "beaked",
    end: "eye",
    eye: "in",
    wire: 1.85,
    finish: "bronze",
    note: "Eyed hair-rig hook. The photo’s Pellet Waggler and X-Strong are the eyed references for the bend and the straight point. Warm bronze.",
  },
  swept: {
    shape: "swept",
    label: "QM1",
    shank: 16,
    gape: 16,
    bend: 13,
    point: "offset",
    end: "eye",
    eye: "in",
    wire: 1.9,
    finish: "grey",
    note: "Reference photo: QM1. Short swept shank, in-turned eye, wide open gape. The point rises straight from the round bend and turns in only at the short tip. Darker grey-black than the bronze hooks. A feeder hook, not a pole staple in the starter draft.",
  },
  "pole-special": {
    shape: "pole-special",
    label: "Long shank, straight point",
    shank: 32,
    gape: 13,
    bend: 11,
    point: "straight",
    end: "spade",
    eye: "inline",
    wire: 1.3,
    finish: "bronze",
    note: "Long shank and long straight point, drawn in the same warm bronze as the other non-QM1 hooks. Sold micro-barbed. Not the same pattern as Preston Natural N-40.",
  },
};

const BY_LIBRARY_ID: Record<string, HookShapeId> = {
  "light-wide-gape": "round-wide",
  "fine-pellet": "pellet",
  "fine-silver": "long-fine",
  "strong-wide-gape": "wide-strong",
  margin: "margin",
  paste: "paste",
  hair: "hair-eyed",
};

export function hookShape(hook: Pick<HookInput, "libraryId" | "pattern">): HookProfile {
  const id = hook.libraryId;
  if (id && BY_LIBRARY_ID[id]) return SHAPES[BY_LIBRARY_ID[id]];
  const text = (hook.pattern ?? "").toLowerCase();
  if (text.includes("qm1") || text.includes("swept")) return SHAPES.swept;
  if (text.includes("mwg") || text.includes("hair") || text.includes("band")) return SHAPES["hair-eyed"];
  if (text.includes("paste")) return SHAPES.paste;
  if (text.includes("margin")) return SHAPES.margin;
  if (text.includes("xs") || text.includes("kaizen") || text.includes("strong")) {
    return SHAPES["wide-strong"];
  }
  if (text.includes("pole special") || text.includes("n-40") || text.includes("n40") || text.includes("nickel")) {
    return SHAPES["pole-special"];
  }
  if (text.includes("maggot") || text.includes("long")) return SHAPES["long-fine"];
  if (text.includes("fine wide") || text.includes("silver")) return SHAPES["fine-wide"];
  if (text.includes("pellet") || text.includes("f1") || text.includes("waggler")) return SHAPES.pellet;
  if (text.includes("x-strong") || text.includes("x strong")) return SHAPES["wide-strong"];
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
  SHAPES.margin,
  SHAPES.paste,
  SHAPES["hair-eyed"],
  SHAPES.swept,
  SHAPES["pole-special"],
];

export function profileForShape(shape: HookShapeId): HookProfile {
  return SHAPES[shape];
}

/** Photo hooks, left to right, with the crop used in the gallery comparison. */
export const GALLERY_HOOK_REFERENCES: readonly {
  label: string;
  profile: HookProfile;
  cropX: number;
  cropW: number;
}[] = [
  { label: "QM1", profile: SHAPES.swept, cropX: 8, cropW: 196 },
  {
    label: "Pellet Waggler",
    profile: { ...SHAPES.pellet, end: "eye", eye: "inline" },
    cropX: 210,
    cropW: 196,
  },
  {
    label: "X-Strong",
    profile: { ...SHAPES["wide-strong"], end: "eye", eye: "inline" },
    cropX: 418,
    cropW: 206,
  },
  {
    label: "LWG",
    profile: { ...SHAPES["round-wide"], end: "spade" },
    cropX: 642,
    cropW: 180,
  },
  {
    label: "LWG Spade",
    profile: { ...SHAPES["round-wide"], end: "spade", wire: 1.85 },
    cropX: 830,
    cropW: 214,
  },
];
