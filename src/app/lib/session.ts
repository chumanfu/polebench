import {
  OLIVETTE_MAX_G,
  OLIVETTE_MIN_G,
  addShot,
  applySuggestion,
  buoyancyOf,
  changeHook,
  changeHooklength,
  changeShotSize,
  cloneRigRecord,
  constrainShotPosition,
  migrateRig,
  moveShot,
  nudgeConstrained,
  proposeNewShotPosition,
  removeShot,
  restoreSuggestedPlacement,
  suggest,
  type AdjustmentResult,
  type BuoyancyResult,
  type DisplayUnit,
  type HookInput,
  type Rig,
  type ShotSize,
  type SuggestionResult,
} from "../../engine/index.js";
import { emptyForm, formFromRig, parseForm, suggestOptionsFor, type RigForm } from "./form.js";

export type Screen = "start" | "inputs" | "result";

export interface BuilderSession {
  screen: Screen;
  form: RigForm;
  rig: Rig | null;
  suggestion: SuggestionResult | null;
  buoyancy: BuoyancyResult | null;
  undoStack: Rig[];
  redoStack: Rig[];
  message: string | null;
  savedId: string | null;
  confirmSuggestAgain: boolean;
}

export interface SavedRigRecord {
  id: string;
  name: string;
  rig: Rig;
  updatedAt: string;
}

export function createSession(unit: DisplayUnit = "ft-in"): BuilderSession {
  return {
    screen: "start",
    form: emptyForm(unit),
    rig: null,
    suggestion: null,
    buoyancy: null,
    undoStack: [],
    redoStack: [],
    message: null,
    savedId: null,
    confirmSuggestAgain: false,
  };
}

export function hasWorkInProgress(session: BuilderSession): boolean {
  return session.rig !== null || session.screen !== "start";
}

function cloneRig(rig: Rig): Rig {
  return cloneRigRecord(rig);
}

function withMessage(session: BuilderSession, message: string | null): BuilderSession {
  return { ...session, message };
}

function stampResultRig(base: Rig, previous: Rig, form: RigForm): Rig {
  const name = form.name || previous.name;
  const notes =
    form.bait || form.venue
      ? {
          ...(form.bait ? { bait: form.bait } : {}),
          ...(form.venue ? { venue: form.venue } : {}),
        }
      : undefined;
  return {
    ...base,
    ...(previous.createdAt ? { createdAt: previous.createdAt } : {}),
    updatedAt: new Date().toISOString(),
    displayUnit: form.displayUnit,
    ...(name ? { name } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function startNewRig(session: BuilderSession): BuilderSession {
  return {
    ...createSession(session.form.displayUnit),
    screen: "inputs",
    form: emptyForm(session.form.displayUnit),
  };
}

export function continueRig(session: BuilderSession): BuilderSession {
  if (!session.rig && session.screen === "start") {
    return { ...session, screen: "inputs" };
  }
  return { ...session, screen: session.rig ? "result" : "inputs", message: null };
}

export function setUnit(session: BuilderSession, unit: DisplayUnit): BuilderSession {
  const form = { ...session.form, displayUnit: unit };
  const rig = session.rig ? { ...session.rig, displayUnit: unit } : null;
  return { ...session, form, rig };
}

export function updateForm(session: BuilderSession, form: RigForm): BuilderSession {
  return { ...session, form, message: null };
}

export function suggestFromForm(session: BuilderSession): BuilderSession {
  const parsed = parseForm(session.form);
  if (!parsed.ok || !parsed.rig) {
    return {
      ...session,
      screen: "inputs",
      message: parsed.errors[0]?.message ?? "The rig is not ready to suggest shot.",
    };
  }
  const suggestion = suggest(parsed.rig, suggestOptionsFor(session.form));
  if (!suggestion.ok) {
    return {
      ...session,
      screen: "inputs",
      suggestion,
      message: suggestion.errors[0]?.message ?? suggestion.flags[0]?.message ?? "Shot could not be suggested.",
    };
  }
  const rig = applySuggestion(parsed.rig, suggestion);
  const now = new Date().toISOString();
  const stamped: Rig = {
    ...rig,
    createdAt: session.rig?.createdAt ?? now,
    updatedAt: now,
    displayUnit: session.form.displayUnit,
  };
  return {
    ...session,
    screen: "result",
    rig: stamped,
    suggestion,
    buoyancy: suggestion.buoyancy,
    undoStack: [],
    redoStack: [],
    message: null,
    confirmSuggestAgain: false,
  };
}

function applyAdjustment(session: BuilderSession, result: AdjustmentResult): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  if (!result.ok) return withMessage(session, result.errors[0]?.message ?? "That edit was refused.");
  const previous = cloneRig(session.rig);
  const next: Rig = { ...result.rig, updatedAt: new Date().toISOString(), displayUnit: session.form.displayUnit };
  return {
    ...session,
    rig: next,
    form: formFromRig(next, session.form),
    buoyancy: result.buoyancy,
    undoStack: [...session.undoStack, previous],
    redoStack: [],
    message: null,
  };
}

export function addShotToRig(
  session: BuilderSession,
  size: ShotSize,
  positionMm: number,
  count = 1,
): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  const place = proposeNewShotPosition(session.rig, positionMm, session.rig.displayUnit);
  if (!place.ok) return withMessage(session, place.message);
  const n = Math.max(1, Math.min(6, Math.floor(count)));
  let next = session;
  for (let i = 0; i < n; i += 1) {
    if (!next.rig) return next;
    next = applyAdjustment(
      next,
      addShot(next.rig, size, place.positionMm, "dropper", suggestOptionsFor(next.form)),
    );
    if (next.message) return next;
  }
  return next;
}

export function changeHookOnRig(session: BuilderSession, hook: HookInput): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  return applyAdjustment(session, changeHook(session.rig, hook));
}

/**
 * Apply builder inputs on the result page.
 *
 * Manual overrides keep the angler's shot when each piece still fits on the
 * new depth. If none fit, or the pattern choice changed and the override is
 * off, the engine suggests again and the message says so.
 */
export function applyResultForm(session: BuilderSession, form: RigForm): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  const parsed = parseForm(form);
  if (!parsed.ok || !parsed.rig) {
    return {
      ...session,
      form,
      message: parsed.errors[0]?.message ?? "Those inputs are not ready.",
    };
  }
  const previous = cloneRig(session.rig);
  const base = parsed.rig;
  const keepEdits = Boolean(session.rig.manualOverride || session.rig.pattern === "edited");
  const patternChanged =
    (session.rig.suggestedPattern ?? (session.rig.pattern === "edited" ? null : session.rig.pattern)) !==
    form.pattern;

  if (keepEdits && !patternChanged) {
    const kept = session.rig.shot
      .map((item) => {
        if (item.positionMm <= base.depthMm + 1e-6 && item.positionMm > 0) {
          return { ...item, positionMm: Math.min(item.positionMm, base.depthMm) };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (kept.length === 0) {
      const suggestion = suggest(base, suggestOptionsFor(form));
      if (!suggestion.ok) {
        return {
          ...session,
          form,
          message: suggestion.errors[0]?.message ?? "Shot could not be suggested for the new inputs.",
        };
      }
      const stamped = stampResultRig(applySuggestion(base, suggestion), previous, form);
      return {
        ...session,
        form,
        rig: stamped,
        suggestion,
        buoyancy: buoyancyOf(stamped),
        undoStack: [...session.undoStack, previous],
        redoStack: [],
        message: "Your shot no longer fitted the depth. A new suggestion was built.",
        confirmSuggestAgain: false,
      };
    }

    const next = stampResultRig(
      {
        ...base,
        shot: kept.map((item) => ({ ...item })),
        suggestedShot: (previous.suggestedShot ?? []).map((item) => ({ ...item })),
        ...(previous.suggestedPattern || base.suggestedPattern
          ? { suggestedPattern: previous.suggestedPattern ?? base.suggestedPattern }
          : {}),
        pattern: "edited",
        manualOverride: true,
        allowanceG: previous.allowanceG,
      },
      previous,
      form,
    );
    const dropped = previous.shot.length - kept.length;
    return {
      ...session,
      form,
      rig: next,
      buoyancy: buoyancyOf(next),
      undoStack: [...session.undoStack, previous],
      redoStack: [],
      message:
        dropped > 0
          ? "Some shot sat above the new depth and was removed. The rest of your override stays."
          : null,
      confirmSuggestAgain: false,
    };
  }

  const suggestion = suggest(base, suggestOptionsFor(form));
  if (!suggestion.ok) {
    return {
      ...session,
      form,
      message: suggestion.errors[0]?.message ?? "Shot could not be suggested for the new inputs.",
    };
  }
  const stamped = stampResultRig(applySuggestion(base, suggestion), previous, form);
  return {
    ...session,
    form,
    rig: stamped,
    suggestion,
    buoyancy: buoyancyOf(stamped),
    undoStack: [...session.undoStack, previous],
    redoStack: [],
    message: keepEdits ? "The pattern changed, so a new suggestion replaced your override." : null,
    confirmSuggestAgain: false,
  };
}

export function removeShotFromRig(session: BuilderSession, shotId: string): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  return applyAdjustment(session, removeShot(session.rig, shotId, suggestOptionsFor(session.form)));
}

export function moveShotOnRig(session: BuilderSession, shotId: string, positionMm: number): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  const placed = constrainShotPosition(session.rig, shotId, positionMm, session.rig.displayUnit);
  const current = session.rig.shot.find((item) => item.id === shotId);
  if (current && Math.abs(current.positionMm - placed) < 0.05) return session;
  return applyAdjustment(session, moveShot(session.rig, shotId, placed, suggestOptionsFor(session.form)));
}

export function nudgeShot(session: BuilderSession, shotId: string, direction: -1 | 1): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  const placed = nudgeConstrained(session.rig, shotId, direction, session.rig.displayUnit);
  if (placed === null) return withMessage(session, "That shot is not on the rig.");
  return moveShotOnRig(session, shotId, placed);
}

export function resetSuggestedPlacement(session: BuilderSession): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  return applyAdjustment(session, restoreSuggestedPlacement(session.rig, suggestOptionsFor(session.form)));
}

export function resizeShot(session: BuilderSession, shotId: string, size: ShotSize): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  return applyAdjustment(session, changeShotSize(session.rig, shotId, size, suggestOptionsFor(session.form)));
}

export function setHooklength(session: BuilderSession, lengthMm: number): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  return applyAdjustment(session, changeHooklength(session.rig, lengthMm, suggestOptionsFor(session.form)));
}

/**
 * Change the gram marking on a placed olivette. Valid markings are 0.2 g to 12 g.
 */
export function setOlivetteGrams(session: BuilderSession, grams: number): BuilderSession {
  if (!session.rig) return withMessage(session, "There is no rig to adjust.");
  if (!(grams >= OLIVETTE_MIN_G && grams <= OLIVETTE_MAX_G)) {
    return withMessage(session, `Olivette grams must be from ${OLIVETTE_MIN_G} g to ${OLIVETTE_MAX_G} g.`);
  }
  const olivette = session.rig.shot.find((item) => item.group === "olivette");
  if (!olivette) return withMessage(session, "This rig has no olivette to change.");
  const previous = cloneRig(session.rig);
  const shot = session.rig.shot.map((item) =>
    item.id === olivette.id ? { ...item, olivetteMarkingG: grams, weightG: grams } : item,
  );
  const next: Rig = {
    ...session.rig,
    shot,
    pattern: "edited",
    updatedAt: new Date().toISOString(),
  };
  const form = { ...session.form, olivetteGramsText: String(grams) };
  return {
    ...session,
    rig: next,
    form,
    buoyancy: buoyancyOf(next),
    undoStack: [...session.undoStack, previous],
    redoStack: [],
    message: null,
  };
}

export function undo(session: BuilderSession): BuilderSession {
  const previous = session.undoStack.at(-1);
  if (!previous || !session.rig) return session;
  return {
    ...session,
    rig: cloneRig(previous),
    form: formFromRig(previous, session.form),
    buoyancy: buoyancyOf(previous),
    undoStack: session.undoStack.slice(0, -1),
    redoStack: [...session.redoStack, cloneRig(session.rig)],
    message: null,
  };
}

export function redo(session: BuilderSession): BuilderSession {
  const next = session.redoStack.at(-1);
  if (!next || !session.rig) return session;
  return {
    ...session,
    rig: cloneRig(next),
    form: formFromRig(next, session.form),
    buoyancy: buoyancyOf(next),
    redoStack: session.redoStack.slice(0, -1),
    undoStack: [...session.undoStack, cloneRig(session.rig)],
    message: null,
  };
}

export function requestSuggestAgain(session: BuilderSession): BuilderSession {
  if (session.rig?.pattern === "edited" || session.undoStack.length > 0) {
    return { ...session, confirmSuggestAgain: true, message: null };
  }
  return suggestFromForm({ ...session, form: session.rig ? formFromRig(session.rig, session.form) : session.form });
}

export function cancelSuggestAgain(session: BuilderSession): BuilderSession {
  return { ...session, confirmSuggestAgain: false };
}

export function confirmSuggestAgain(session: BuilderSession): BuilderSession {
  const form = session.rig ? formFromRig(session.rig, session.form) : session.form;
  return suggestFromForm({ ...session, form, confirmSuggestAgain: false });
}

export function openSavedRig(session: BuilderSession, record: SavedRigRecord): BuilderSession {
  const migrated = migrateRig(record.rig) ?? record.rig;
  const rig = cloneRig(migrated);
  return {
    ...createSession(rig.displayUnit),
    screen: rig.shot.length > 0 ? "result" : "inputs",
    form: formFromRig(rig),
    rig,
    suggestion: null,
    buoyancy: buoyancyOf(rig),
    savedId: record.id,
  };
}

export function markSaved(session: BuilderSession, id: string, name: string): BuilderSession {
  if (!session.rig) return session;
  const rig = { ...session.rig, name, updatedAt: new Date().toISOString() };
  return { ...session, rig, form: { ...session.form, name }, savedId: id, message: "Rig saved on this device." };
}

/** Keep the in-progress session name in step when the library copy is renamed. */
export function applyRenamedSave(session: BuilderSession, id: string, name: string): BuilderSession {
  if (session.savedId !== id || !session.rig) return session;
  const rig = { ...session.rig, name, updatedAt: new Date().toISOString() };
  return { ...session, rig, form: { ...session.form, name }, message: null };
}

/** If the opened save was deleted, later saves create a new local record. */
export function forgetDeletedSave(session: BuilderSession, id: string): BuilderSession {
  if (session.savedId !== id) return session;
  return { ...session, savedId: null, message: null };
}

export function goToInputs(session: BuilderSession): BuilderSession {
  return { ...session, screen: "inputs", confirmSuggestAgain: false };
}

export function goToStart(session: BuilderSession): BuilderSession {
  return { ...session, screen: "start", confirmSuggestAgain: false };
}
