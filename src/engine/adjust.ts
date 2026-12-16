import { checkBuoyancy } from "./buoyancy.js";
import { roundGrams } from "./grams.js";
import { isShotSize, shotWeightG, type ShotSize } from "./shot-scale.js";
import { suggest, type SuggestOptions } from "./suggest.js";
import type { PatternId } from "./types.js";
import type { AdjustmentResult, FieldIssue, Rig, ShotGroup, ShotItem } from "./types.js";
import { positionOnLine, validateRig } from "./validate.js";

function fail(rig: Rig, field: string, message: string): AdjustmentResult {
  return {
    ok: false,
    rig,
    buoyancy: checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG),
    errors: [{ field, message }],
  };
}

function nextId(rig: Rig): string {
  let max = 0;
  for (const item of rig.shot) {
    const match = /^shot-(\d+)$/.exec(item.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `shot-${max + 1}`;
}

function sameSuggestion(rig: Rig, options?: SuggestOptions): boolean {
  if (!rig.suggestedPattern) return false;
  const fresh = suggest(
    { ...rig, pattern: rig.suggestedPattern, shot: [] },
    options,
  );
  if (!fresh.ok) return false;
  if (fresh.shot.length !== rig.shot.length) return false;
  const left = [...rig.shot].sort((a, b) => a.positionMm - b.positionMm || a.id.localeCompare(b.id));
  const right = [...fresh.shot].sort((a, b) => a.positionMm - b.positionMm);
  return left.every((item, index) => {
    const other = right[index];
    if (!other) return false;
    return (
      item.group === other.group &&
      item.size === other.size &&
      item.olivetteMarkingG === other.olivetteMarkingG &&
      Math.abs(item.positionMm - other.positionMm) < 0.05
    );
  });
}

function finishEdit(rig: Rig, options?: SuggestOptions): AdjustmentResult {
  const pattern = sameSuggestion(rig, options) && rig.suggestedPattern ? rig.suggestedPattern : "edited";
  const next: Rig = {
    ...rig,
    pattern,
    manualOverride: pattern === "edited",
    shot: rig.shot.map((item) => ({ ...item })),
    suggestedShot: (rig.suggestedShot ?? []).map((item) => ({ ...item })),
  };
  return {
    ok: true,
    rig: next,
    buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
    errors: [],
  };
}

export function addShot(
  rig: Rig,
  size: ShotSize,
  positionMm: number,
  group: ShotGroup = "dropper",
  options?: SuggestOptions,
): AdjustmentResult {
  if (!isShotSize(size)) return fail(rig, "size", "Shot size must be a standard size.");
  if (!positionOnLine(positionMm, rig.depthMm)) {
    return fail(rig, "positionMm", "A shot position outside the line is refused.");
  }
  const item: ShotItem = {
    id: nextId(rig),
    size,
    weightG: shotWeightG(size),
    positionMm,
    group,
  };
  return finishEdit({ ...rig, shot: [...rig.shot, item] }, options);
}

export function removeShot(rig: Rig, shotId: string, options?: SuggestOptions): AdjustmentResult {
  if (!rig.shot.some((item) => item.id === shotId)) {
    return fail(rig, "shotId", "That shot is not on the rig.");
  }
  return finishEdit({ ...rig, shot: rig.shot.filter((item) => item.id !== shotId) }, options);
}

export function moveShot(
  rig: Rig,
  shotId: string,
  positionMm: number,
  options?: SuggestOptions,
): AdjustmentResult {
  if (!positionOnLine(positionMm, rig.depthMm)) {
    return fail(rig, "positionMm", "Shot position must stay on the line.");
  }
  if (!rig.shot.some((item) => item.id === shotId)) {
    return fail(rig, "shotId", "That shot is not on the rig.");
  }
  const shot = rig.shot.map((item) => (item.id === shotId ? { ...item, positionMm } : item));
  return finishEdit({ ...rig, shot }, options);
}

export function changeShotSize(
  rig: Rig,
  shotId: string,
  size: ShotSize,
  options?: SuggestOptions,
): AdjustmentResult {
  if (!isShotSize(size)) return fail(rig, "size", "Shot size must be a standard size.");
  const current = rig.shot.find((item) => item.id === shotId);
  if (!current) return fail(rig, "shotId", "That shot is not on the rig.");
  if (current.group === "olivette") {
    return fail(rig, "size", "An olivette keeps its gram marking. It is not resized as a shot.");
  }
  const shot = rig.shot.map((item) =>
    item.id === shotId ? { ...item, size, weightG: shotWeightG(size) } : item,
  );
  return finishEdit({ ...rig, shot }, options);
}

export function changeHooklength(
  rig: Rig,
  lengthMm: number,
  options?: SuggestOptions,
): AdjustmentResult {
  const mainlineMm = Math.max(0, rig.depthMm - rig.hooklength.lengthMm);
  const depthMm = mainlineMm + lengthMm;
  if (!(lengthMm > 0) || lengthMm >= depthMm) {
    return fail(
      rig,
      "hooklength.lengthMm",
      "Hooklength length must stay greater than 0 and less than the total fishing length.",
    );
  }
  // Growing the hooklength grows total fishing length. Raise the swim if needed.
  const swimDepthMm = Math.max(rig.swimDepthMm, depthMm);
  const next: Rig = {
    ...rig,
    depthMm,
    swimDepthMm,
    hooklength: { ...rig.hooklength, lengthMm },
  };
  // Positions are measured from the hook, so they stay put. Mainline depth is kept.
  const validation = validateRig(next);
  if (!validation.ok) {
    const first = validation.errors[0];
    return fail(
      rig,
      first?.field ?? "hooklength.lengthMm",
      first?.message ?? "Hooklength change is not valid.",
    );
  }
  return finishEdit(next, options);
}

/** Change total fishing length (float to hook). Swim depth is left alone. */
export function changeDepth(rig: Rig, depthMm: number): AdjustmentResult {
  const offender = rig.shot.find((item) => item.positionMm > depthMm);
  if (offender) {
    return fail(
      rig,
      "depthMm",
      `Depth change refused: ${offender.id} would sit above the float.`,
    );
  }
  const next = { ...rig, depthMm };
  const validation = validateRig(next);
  if (!validation.ok) {
    const first = validation.errors[0];
    return fail(rig, first?.field ?? "depthMm", first?.message ?? "Fishing depth is outside the decided limits.");
  }
  return finishEdit(next);
}

/** Change swim depth (surface to bed). Fishing length is left alone. */
export function changeSwimDepth(rig: Rig, swimDepthMm: number): AdjustmentResult {
  const next = { ...rig, swimDepthMm };
  const validation = validateRig(next);
  if (!validation.ok) {
    const first = validation.errors[0];
    return fail(rig, first?.field ?? "swimDepthMm", first?.message ?? "Swim depth is outside the decided limits.");
  }
  return finishEdit(next);
}

export function changeCapacity(rig: Rig, capacityG: number): AdjustmentResult {
  const next: Rig = { ...rig, float: { ...rig.float, capacityG: roundGrams(capacityG) } };
  const validation = validateRig(next);
  if (!validation.ok) {
    const first = validation.errors[0];
    return fail(rig, first?.field ?? "float.capacityG", first?.message ?? "Capacity is not valid.");
  }
  // Current shot stay. The caller can suggest again.
  return {
    ok: true,
    rig: next,
    buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
    errors: [],
  };
}

export function changeMainlineDiameter(rig: Rig, diameterMm: number): AdjustmentResult {
  if (!(diameterMm > 0)) return fail(rig, "mainline.diameterMm", "Mainline diameter must be greater than 0.");
  const next: Rig = { ...rig, mainline: { ...rig.mainline, diameterMm } };
  return {
    ok: true,
    rig: next,
    buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
    errors: [],
  };
}

export function changeHook(rig: Rig, hook: Rig["hook"]): AdjustmentResult {
  if (!(hook.size > 0) || !Number.isFinite(hook.size)) {
    return fail(rig, "hook.size", "Hook size must be a UK size number.");
  }
  const next: Rig = {
    ...rig,
    hook: { ...hook },
  };
  // Hook pattern and size do not change the shot maths. Keep the current shot.
  return {
    ok: true,
    rig: next,
    buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
    errors: [],
  };
}

export function restoreSuggestedPlacement(rig: Rig, options?: SuggestOptions): AdjustmentResult {
  const stored = rig.suggestedShot ?? [];
  if (stored.length > 0) {
    const next: Rig = {
      ...rig,
      pattern: rig.suggestedPattern ?? rig.pattern,
      manualOverride: false,
      shot: stored.map((item) => ({ ...item })),
      suggestedShot: stored.map((item) => ({ ...item })),
    };
    return {
      ok: true,
      rig: next,
      buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
      errors: [],
    };
  }
  const pattern: PatternId =
    rig.suggestedPattern ?? (rig.pattern === "edited" ? "bulk-plus-droppers" : rig.pattern);
  const suggestion = suggest({ ...rig, pattern, shot: [] }, options);
  if (!suggestion.ok || !suggestion.pattern) {
    return fail(rig, "pattern", suggestion.errors[0]?.message ?? "The engine placement could not be restored.");
  }
  const next: Rig = {
    ...rig,
    pattern: suggestion.pattern,
    suggestedPattern: suggestion.pattern,
    manualOverride: false,
    shot: suggestion.shot.map((item) => ({ ...item })),
    suggestedShot: suggestion.shot.map((item) => ({ ...item })),
    allowanceG: suggestion.allowanceG,
  };
  return {
    ok: true,
    rig: next,
    buoyancy: checkBuoyancy(next.shot, next.float.capacityG, next.allowanceG),
    errors: [],
  };
}

export function buoyancyOf(rig: Rig) {
  return checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG);
}

export function adjustmentErrors(result: AdjustmentResult): FieldIssue[] {
  return result.errors;
}
