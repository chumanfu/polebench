import { describe, expect, it } from "vitest";
import { emptyForm } from "../src/app/lib/form.js";
import { createSession, startNewRig, suggestFromForm, updateForm } from "../src/app/lib/session.js";
import { inchesToMm, proposeNewShotPosition } from "../src/engine/index.js";

function sampleRig() {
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
  return suggestFromForm(updateForm(startNewRig(createSession()), form)).rig!;
}

describe("proposeNewShotPosition", () => {
  it("snaps a free spot on the line", () => {
    const rig = sampleRig();
    const result = proposeNewShotPosition(rig, inchesToMm(5.1));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.positionMm).toBeCloseTo(inchesToMm(5), 5);
  });

  it("allows stacking on an existing shot", () => {
    const rig = sampleRig();
    const existing = rig.shot[0]!;
    const result = proposeNewShotPosition(rig, existing.positionMm);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.positionMm).toBeCloseTo(existing.positionMm, 5);
  });

  it("refuses a snap that lands beside a shot that is not on the grid", () => {
    const rig = sampleRig();
    const odd = {
      ...rig.shot[0]!,
      id: "odd",
      positionMm: inchesToMm(5) + 0.4,
    };
    const next = { ...rig, shot: [...rig.shot, odd] };
    const result = proposeNewShotPosition(next, inchesToMm(5));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/too close/i);
  });

  it("refuses a spot below the snap floor", () => {
    const rig = sampleRig();
    const result = proposeNewShotPosition(rig, 0);
    expect(result.ok).toBe(false);
  });
});
