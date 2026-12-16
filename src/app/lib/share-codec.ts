import {
  SCHEMA_VERSION,
  isShotSize,
  migrateRig,
  validateRig,
  type BarbState,
  type DisplayUnit,
  type FloatInput,
  type HookInput,
  type HooklengthInput,
  type LineInput,
  type PatternId,
  type PatternName,
  type PatternOptions,
  type Rig,
  type RigNotes,
  type ShotGroup,
  type ShotItem,
  type ValueSource,
} from "../../engine/index.js";

/** Full share URL cap. Above this, refuse the link and offer the image. */
export const SHARE_LINK_MAX_CHARS = 1800;

export const SHARE_HASH_PREFIX = "#/r/";

export type ShareDecodeError =
  | "damaged"
  | "newer-schema"
  | "invalid-rig";

export interface ShareDecodeOk {
  ok: true;
  formatVersion: number;
  rig: Rig;
}

export interface ShareDecodeFail {
  ok: false;
  error: ShareDecodeError;
  message: string;
}

export type ShareDecodeResult = ShareDecodeOk | ShareDecodeFail;

export interface ShareEncodeOk {
  ok: true;
  hash: string;
  url: string;
}

export interface ShareEncodeTooLong {
  ok: false;
  error: "too-long";
  message: string;
  length: number;
}

export type ShareEncodeResult = ShareEncodeOk | ShareEncodeTooLong;

interface CompactShot {
  i: string;
  z?: string;
  o?: number;
  w: number;
  p: number;
  g: ShotGroup;
}

interface CompactRig {
  v: number;
  n: string;
  f: FloatInput;
  ml: LineInput;
  hl: HooklengthInput;
  hk: HookInput;
  d: number;
  /** Swim depth. Absent on older shares; decode falls back to fishing depth. */
  sd?: number;
  p: PatternName;
  sp?: string;
  po: PatternOptions;
  s: CompactShot[];
  ss?: CompactShot[];
  mo?: boolean;
  a: number;
  sc: string;
  u: DisplayUnit;
  notes?: RigNotes;
}

const DAMAGED = "This share link is damaged. No rig was opened.";
const NEWER = "This link needs a newer PoleBench. No rig was opened.";
const INVALID = "This share link does not describe a valid rig. No rig was opened.";
const TOO_LONG =
  "This rig is too long for a reliable share link. Share it as an image instead.";

const PATTERNS = new Set<PatternName>([
  "bulk-plus-droppers",
  "bulk-only",
  "strung",
  "olivette",
  "locking-shot",
  "edited",
]);

const GROUPS = new Set<ShotGroup>(["bulk", "dropper", "strung", "locking", "olivette"]);
const SOURCES = new Set<ValueSource>(["library", "manual"]);
const BARBS = new Set<BarbState>(["barbless", "barbed", "not-stated"]);
const UNITS = new Set<DisplayUnit>(["ft-in", "m"]);

function fail(error: ShareDecodeError, message: string): ShareDecodeFail {
  return { ok: false, error, message };
}

export function displayShareName(name: string | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Untitled rig";
}

export function compactShareRig(rig: Rig, includeNotes = false): CompactRig {
  const current = migrateRig(rig) ?? rig;
  const compact: CompactRig = {
    v: SCHEMA_VERSION,
    n: displayShareName(rig.name),
    f: { ...current.float },
    ml: { ...current.mainline },
    hl: { lengthMm: current.hooklength.lengthMm, line: { ...current.hooklength.line } },
    hk: { ...current.hook },
    d: current.depthMm,
    sd: current.swimDepthMm,
    p: current.pattern,
    po: { ...current.patternOptions },
    s: current.shot.map(compactShot),
    a: current.allowanceG,
    sc: current.shotScaleId,
    u: current.displayUnit,
  };
  if (current.name) compact.n = displayShareName(current.name);
  if (current.suggestedPattern) compact.sp = current.suggestedPattern;
  if (current.manualOverride) compact.mo = true;
  if (current.suggestedShot && current.suggestedShot.length > 0) compact.ss = current.suggestedShot.map(compactShot);
  if (includeNotes && current.notes && (current.notes.bait || current.notes.venue)) {
    compact.notes = {
      ...(current.notes.bait ? { bait: current.notes.bait } : {}),
      ...(current.notes.venue ? { venue: current.notes.venue } : {}),
    };
  }
  return compact;
}

function compactShot(item: ShotItem): CompactShot {
  return {
    i: item.id,
    ...(item.size ? { z: item.size } : {}),
    ...(item.olivetteMarkingG !== undefined ? { o: item.olivetteMarkingG } : {}),
    w: item.weightG,
    p: item.positionMm,
    g: item.group,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function blobFromBytes(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer]);
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = blobFromBytes(bytes).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const stream = blobFromBytes(bytes).stream().pipeThrough(new DecompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readSource(value: unknown): ValueSource | null {
  return typeof value === "string" && SOURCES.has(value as ValueSource) ? (value as ValueSource) : null;
}

function readFloat(value: unknown): FloatInput | null {
  const row = asRecord(value);
  if (!row) return null;
  const source = readSource(row.source);
  if (!source || typeof row.capacityG !== "number" || !Number.isFinite(row.capacityG)) return null;
  return {
    source,
    capacityG: row.capacityG,
    ...(typeof row.libraryId === "string" ? { libraryId: row.libraryId } : {}),
    ...(typeof row.rating === "string" ? { rating: row.rating } : {}),
    ...(typeof row.shape === "string" ? { shape: row.shape } : {}),
    ...(typeof row.stem === "string" ? { stem: row.stem } : {}),
  };
}

function readLine(value: unknown): LineInput | null {
  const row = asRecord(value);
  if (!row) return null;
  const source = readSource(row.source);
  if (!source || typeof row.diameterMm !== "number" || !Number.isFinite(row.diameterMm)) return null;
  return {
    source,
    diameterMm: row.diameterMm,
    ...(typeof row.libraryId === "string" ? { libraryId: row.libraryId } : {}),
    ...(typeof row.breakingStrainLb === "string" ? { breakingStrainLb: row.breakingStrainLb } : {}),
  };
}

function readHooklength(value: unknown): HooklengthInput | null {
  const row = asRecord(value);
  if (!row || typeof row.lengthMm !== "number" || !Number.isFinite(row.lengthMm)) return null;
  const line = readLine(row.line);
  if (!line) return null;
  return { lengthMm: row.lengthMm, line };
}

function readHook(value: unknown): HookInput | null {
  const row = asRecord(value);
  if (!row) return null;
  const source = readSource(row.source);
  const barb = typeof row.barb === "string" && BARBS.has(row.barb as BarbState) ? (row.barb as BarbState) : null;
  if (!source || !barb || typeof row.size !== "number" || !Number.isFinite(row.size)) return null;
  return {
    source,
    size: row.size,
    barb,
    ...(typeof row.libraryId === "string" ? { libraryId: row.libraryId } : {}),
    ...(typeof row.pattern === "string" ? { pattern: row.pattern } : {}),
  };
}

function readPatternOptions(value: unknown): PatternOptions | null {
  const row = asRecord(value);
  if (!row) return null;
  const options: PatternOptions = {};
  if (row.dropperCount !== undefined) {
    if (typeof row.dropperCount !== "number" || !Number.isInteger(row.dropperCount)) return null;
    options.dropperCount = row.dropperCount;
  }
  if (row.strungGapMm !== undefined) {
    if (typeof row.strungGapMm !== "number" || !Number.isFinite(row.strungGapMm)) return null;
    options.strungGapMm = row.strungGapMm;
  }
  if (row.droppersBelowOlivette !== undefined) {
    if (typeof row.droppersBelowOlivette !== "boolean") return null;
    options.droppersBelowOlivette = row.droppersBelowOlivette;
  }
  return options;
}

function readShot(value: unknown): ShotItem | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.i !== "string" || typeof row.w !== "number" || typeof row.p !== "number") return null;
  if (typeof row.g !== "string" || !GROUPS.has(row.g as ShotGroup)) return null;
  if (!Number.isFinite(row.w) || !Number.isFinite(row.p)) return null;
  const item: ShotItem = {
    id: row.i,
    weightG: row.w,
    positionMm: row.p,
    group: row.g as ShotGroup,
  };
  if (row.z !== undefined) {
    if (typeof row.z !== "string" || !isShotSize(row.z)) return null;
    item.size = row.z;
  }
  if (row.o !== undefined) {
    if (typeof row.o !== "number" || !Number.isFinite(row.o) || row.o <= 0) return null;
    item.olivetteMarkingG = row.o;
  }
  if (item.group === "olivette") {
    if (item.olivetteMarkingG === undefined) return null;
  } else if (!item.size) {
    return null;
  }
  return item;
}

function readNotes(value: unknown): RigNotes | null | undefined {
  if (value === undefined) return undefined;
  const row = asRecord(value);
  if (!row) return null;
  const notes: RigNotes = {};
  if (row.bait !== undefined) {
    if (typeof row.bait !== "string") return null;
    if (row.bait) notes.bait = row.bait;
  }
  if (row.venue !== undefined) {
    if (typeof row.venue !== "string") return null;
    if (row.venue) notes.venue = row.venue;
  }
  return notes;
}

export function rigFromCompact(value: unknown): Rig | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.v !== "number" || row.v < 1 || row.v > SCHEMA_VERSION) return null;
  if (typeof row.n !== "string") return null;
  const float = readFloat(row.f);
  const mainline = readLine(row.ml);
  const hooklength = readHooklength(row.hl);
  const hook = readHook(row.hk);
  const patternOptions = readPatternOptions(row.po);
  const notes = readNotes(row.notes);
  if (!float || !mainline || !hooklength || !hook || !patternOptions || notes === null) return null;
  if (typeof row.d !== "number" || !Number.isFinite(row.d)) return null;
  if (typeof row.p !== "string" || !PATTERNS.has(row.p as PatternName)) return null;
  if (typeof row.a !== "number" || !Number.isFinite(row.a)) return null;
  if (typeof row.sc !== "string" || !row.sc) return null;
  if (typeof row.u !== "string" || !UNITS.has(row.u as DisplayUnit)) return null;
  if (!Array.isArray(row.s)) return null;
  const shot: ShotItem[] = [];
  for (const item of row.s) {
    const parsed = readShot(item);
    if (!parsed) return null;
    shot.push(parsed);
  }
  const suggestedShot: ShotItem[] = [];
  if (row.ss !== undefined) {
    if (!Array.isArray(row.ss)) return null;
    for (const item of row.ss) {
      const parsed = readShot(item);
      if (!parsed) return null;
      suggestedShot.push(parsed);
    }
  }
  const rig: Rig = {
    schemaVersion: typeof row.v === "number" ? row.v : 1,
    name: displayShareName(row.n),
    float,
    mainline,
    hooklength,
    hook,
    depthMm: row.d,
    swimDepthMm: typeof row.sd === "number" && Number.isFinite(row.sd) ? row.sd : row.d,
    pattern: row.p as PatternName,
    patternOptions,
    shot,
    suggestedShot,
    manualOverride: row.mo === true || row.p === "edited",
    allowanceG: row.a,
    shotScaleId: row.sc,
    displayUnit: row.u as DisplayUnit,
  };
  if (typeof row.sp === "string") rig.suggestedPattern = row.sp as PatternId;
  if (notes && (notes.bait || notes.venue)) rig.notes = notes;
  return migrateRig(rig);
}

export function parseShareHash(hash: string): { version: number; payload: string } | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const match = /^\/r\/(\d+)\.([A-Za-z0-9_-]+)$/.exec(raw);
  if (!match) return null;
  return { version: Number(match[1]), payload: match[2]! };
}

export function shareHashFromLocation(hash: string): string | null {
  return parseShareHash(hash) || /^#?\/r\//.test(hash) ? (hash.startsWith("#") ? hash : `#${hash}`) : null;
}

export function isShareHash(hash: string): boolean {
  const raw = hash.startsWith("#") ? hash : `#${hash}`;
  return raw.startsWith(SHARE_HASH_PREFIX);
}

export async function encodeSharePayload(rig: Rig, includeNotes = false): Promise<string> {
  const json = JSON.stringify(compactShareRig(rig, includeNotes));
  const compressed = await deflate(new TextEncoder().encode(json));
  return `${SCHEMA_VERSION}.${bytesToBase64Url(compressed)}`;
}

export async function encodeShareLink(
  rig: Rig,
  options: { includeNotes?: boolean; origin: string; pathname?: string } ,
): Promise<ShareEncodeResult> {
  const payload = await encodeSharePayload(rig, options.includeNotes === true);
  const hash = `${SHARE_HASH_PREFIX}${payload}`;
  const path = options.pathname && options.pathname !== "" ? options.pathname : "/";
  const url = `${options.origin}${path}${hash}`;
  if (url.length > SHARE_LINK_MAX_CHARS) {
    return { ok: false, error: "too-long", message: TOO_LONG, length: url.length };
  }
  return { ok: true, hash, url };
}

export async function decodeShareHash(hash: string): Promise<ShareDecodeResult> {
  const parsed = parseShareHash(hash);
  if (!parsed) return fail("damaged", DAMAGED);
  if (parsed.version > SCHEMA_VERSION) return fail("newer-schema", NEWER);
  if (parsed.version < 1) return fail("damaged", DAMAGED);
  const bytes = base64UrlToBytes(parsed.payload);
  if (!bytes || bytes.length === 0) return fail("damaged", DAMAGED);
  const inflated = await inflate(bytes);
  if (!inflated) return fail("damaged", DAMAGED);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(inflated));
  } catch {
    return fail("damaged", DAMAGED);
  }
  const row = asRecord(json);
  if (!row || typeof row.v !== "number") return fail("damaged", DAMAGED);
  if (row.v > SCHEMA_VERSION) return fail("newer-schema", NEWER);
  if (row.v !== parsed.version) return fail("damaged", DAMAGED);
  if (row.v < 1) return fail("damaged", DAMAGED);
  const rig = rigFromCompact(json);
  if (!rig) return fail("invalid-rig", INVALID);
  const validation = validateRig(rig);
  if (!validation.ok) return fail("invalid-rig", INVALID);
  return { ok: true, formatVersion: parsed.version, rig };
}
