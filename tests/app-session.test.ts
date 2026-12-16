import { describe, expect, it } from "vitest";
import { emptyForm } from "../src/app/lib/form.js";
import {
  addShotToRig,
  applyResultForm,
  confirmSuggestAgain,
  applyRenamedSave,
  createSession,
  forgetDeletedSave,
  markSaved,
  nudgeShot,
  removeShotFromRig,
  requestSuggestAgain,
  resizeShot,
  setHooklength,
  startNewRig,
  suggestFromForm,
  undo,
  updateForm,
} from "../src/app/lib/session.js";
import { inchesToMm } from "../src/engine/index.js";

function example2Session() {
  const form = emptyForm();
  form.floatEntry = "grams";
  form.capacityText = "0.40";
  form.depthFeet = "3";
  form.depthInches = "0";
  form.mainlineEntry = "manual";
  form.mainlineDiameterText = "0.16";
  form.hooklineEntry = "manual";
  form.hooklineDiameterText = "0.14";
  form.hooklengthLengthEntry = "manual";
  form.hooklengthFeet = "0";
  form.hooklengthInches = "4";
  form.hookSizeText = "16";
  form.pattern = "bulk-plus-droppers";
  form.dropperCountText = "2";
  return updateForm(startNewRig(createSession()), form);
}

describe("builder session", () => {
  it("suggests only after the form is valid and records a cocked deck rig", () => {
    const session = suggestFromForm(example2Session());
    expect(session.screen).toBe("result");
    expect(session.suggestion?.ok).toBe(true);
    expect(session.rig?.shot.length).toBeGreaterThan(0);
    expect(session.buoyancy?.state).toBe("cocked");
  });

  it("matches the example 2 adjustment states", () => {
    let session = suggestFromForm(example2Session());
    const dropper = session.rig?.shot.find((item) => item.group === "dropper");
    const bulk = session.rig?.shot.find((item) => item.size === "No. 6" || item.group === "bulk");
    expect(dropper).toBeTruthy();
    expect(bulk).toBeTruthy();

    session = addShotToRig(session, "No. 12", inchesToMm(2));
    expect(session.buoyancy?.state).toBe("sitting-low");

    session = undo(session);
    session = removeShotFromRig(session, bulk!.id);
    expect(session.buoyancy?.state).toBe("sitting-high");

    session = undo(session);
    session = resizeShot(session, dropper!.id, "No. 11");
    expect(session.buoyancy?.state).toBe("cocked");
  });

  it("leaves shot positions measured from the hook when the hooklength changes", () => {
    let session = suggestFromForm(example2Session());
    const before = session.rig!.shot.map((item) => item.positionMm);
    session = setHooklength(session, inchesToMm(6));
    expect(session.rig?.hooklength.lengthMm).toBeCloseTo(inchesToMm(6), 5);
    expect(session.rig?.shot.map((item) => item.positionMm)).toEqual(before);
    expect(session.buoyancy?.state).toBe("cocked");
  });

  it("refuses a shot position outside the line and restores the previous rig on undo", () => {
    let session = suggestFromForm(example2Session());
    const shotId = session.rig!.shot[0]!.id;
    const startPosition = session.rig!.shot[0]!.positionMm;
    const outside = addShotToRig(session, "No. 10", session.rig!.depthMm + 10);
    expect(outside.rig?.shot.length).toBe(session.rig?.shot.length);
    expect(outside.message).toMatch(/between the hook and the float|outside the line/i);

    const moved = nudgeShot(session, shotId, -1);
    expect(moved.undoStack.length).toBeGreaterThan(0);
    const restored = undo(moved);
    expect(restored.rig?.shot.find((item) => item.id === shotId)?.positionMm).toBe(startPosition);
  });

  it("asks for confirmation before suggest again after an edit", () => {
    let session = suggestFromForm(example2Session());
    session = addShotToRig(session, "No. 12", inchesToMm(2));
    session = requestSuggestAgain(session);
    expect(session.confirmSuggestAgain).toBe(true);
    session = confirmSuggestAgain(session);
    expect(session.confirmSuggestAgain).toBe(false);
    expect(session.rig?.pattern).not.toBe("edited");
  });

  it("places a typed olivette gram and does not invent one", () => {
    const form = emptyForm();
    form.floatEntry = "grams";
    form.capacityText = "1.00";
    form.swimFeet = "10";
    form.swimInches = "0";
    form.depthFeet = "8";
    form.depthInches = "0";
    form.pattern = "olivette";
    form.olivetteGramsText = "0.80";
    form.droppersBelowOlivette = "no";
    const session = suggestFromForm(updateForm(startNewRig(createSession()), form));
    expect(session.suggestion?.ok).toBe(true);
    const olivette = session.rig?.shot.find((item) => item.group === "olivette");
    expect(olivette?.olivetteMarkingG).toBe(0.8);
  });

  it("updates the open session name when that saved rig is renamed", () => {
    let session = suggestFromForm(example2Session());
    session = markSaved(session, "saved-1", "Deck");
    const renamed = applyRenamedSave(session, "saved-1", "Canal deck");
    expect(renamed.rig?.name).toBe("Canal deck");
    expect(renamed.form.name).toBe("Canal deck");
    expect(applyRenamedSave(session, "other", "Ignored").rig?.name).toBe("Deck");
  });

  it("drops the saved id after that library copy is deleted", () => {
    let session = suggestFromForm(example2Session());
    session = markSaved(session, "saved-1", "Deck");
    expect(forgetDeletedSave(session, "saved-1").savedId).toBeNull();
    expect(forgetDeletedSave(session, "other").savedId).toBe("saved-1");
  });

  it("keeps a manual override when result inputs change capacity", () => {
    let session = suggestFromForm(example2Session());
    const dropper = session.rig!.shot.find((item) => item.group === "dropper")!;
    session = resizeShot(session, dropper.id, "No. 11");
    expect(session.rig?.manualOverride || session.rig?.pattern === "edited").toBe(true);
    const before = session.rig!.shot.map((item) => item.id);
    const form = { ...session.form, capacityText: "0.50" };
    session = applyResultForm(session, form);
    expect(session.rig?.float.capacityG).toBeCloseTo(0.5, 5);
    expect(session.rig?.shot.map((item) => item.id)).toEqual(before);
    expect(session.rig?.pattern).toBe("edited");
  });

  it("adds stacked shot from a count", () => {
    let session = suggestFromForm(example2Session());
    const start = session.rig!.shot.length;
    session = addShotToRig(session, "No. 12", inchesToMm(2), 2);
    expect(session.rig?.shot.length).toBe(start + 2);
    const added = session.rig!.shot.filter((item) => item.size === "No. 12");
    expect(added.length).toBeGreaterThanOrEqual(2);
  });
});
