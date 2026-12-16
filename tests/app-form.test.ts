import { describe, expect, it } from "vitest";
import { emptyForm, normalizeForm, parseForm, resolvedCapacity } from "../src/app/lib/form.js";
import { formatLength, formatState, nudgeLabel } from "../src/app/lib/format.js";
import { feetInchesToMm } from "../src/engine/index.js";

describe("rig form", () => {
  it("accepts the default bulk-plus-droppers form", () => {
    const parsed = parseForm(emptyForm());
    expect(parsed.ok).toBe(true);
    expect(parsed.rig?.float.capacityG).toBe(0.4);
    expect(parsed.rig?.pattern).toBe("bulk-plus-droppers");
    expect(parsed.rig?.patternOptions.dropperCount).toBe(2);
    expect(parsed.mainlineDepthMm).toBeCloseTo(feetInchesToMm(4, 0), 5);
    expect(parsed.rig?.depthMm).toBeCloseTo(feetInchesToMm(4, 4), 5);
    expect(parsed.rig?.swimDepthMm).toBeCloseTo(feetInchesToMm(6, 0), 5);
  });

  it("keeps swim depth separate from mainline and total fishing length", () => {
    const form = emptyForm();
    form.swimFeet = "6";
    form.swimInches = "0";
    form.depthFeet = "4";
    form.depthInches = "0";
    form.hooklengthLengthEntry = "manual";
    form.hooklengthFeet = "0";
    form.hooklengthInches = "4";
    const parsed = parseForm(form);
    expect(parsed.ok).toBe(true);
    expect(parsed.swimDepthMm).toBeCloseTo(feetInchesToMm(6, 0), 5);
    expect(parsed.mainlineDepthMm).toBeCloseTo(feetInchesToMm(4, 0), 5);
    expect(parsed.depthMm).toBeCloseTo(feetInchesToMm(4, 4), 5);
    expect(parsed.rig?.hooklength.lengthMm).toBeCloseTo(feetInchesToMm(0, 4), 5);
  });

  it("converts a decided 4x rating to its single gram figure", () => {
    const form = emptyForm();
    form.floatEntry = "rating";
    form.ratingText = "4x16";
    form.capacityText = "";
    const capacity = resolvedCapacity(form);
    expect(capacity).toMatchObject({ status: "grams", capacityG: 0.5, source: "rating" });
    expect(parseForm(form).rig?.float.capacityG).toBe(0.5);
  });

  it("asks for grams when the rating is not in the table", () => {
    const form = emptyForm();
    form.floatEntry = "rating";
    form.ratingText = "4x22";
    form.capacityText = "";
    const parsed = parseForm(form);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.some((issue) => issue.message.includes("not in the conversion table"))).toBe(true);
  });

  it("allows an olivette pattern without typing grams, using the library steps", () => {
    const form = emptyForm();
    form.pattern = "olivette";
    form.floatEntry = "grams";
    form.capacityText = "1.00";
    form.swimFeet = "10";
    form.swimInches = "0";
    form.depthFeet = "8";
    form.depthInches = "0";
    form.droppersBelowOlivette = "no";
    const parsed = parseForm(form);
    expect(parsed.needsOlivetteGrams).toBe(true);
    expect(parsed.ok).toBe(true);
  });

  it("rejects olivette grams outside 0.2 g to 12 g", () => {
    const form = emptyForm();
    form.pattern = "olivette";
    form.floatEntry = "grams";
    form.capacityText = "1.00";
    form.swimFeet = "10";
    form.swimInches = "0";
    form.depthFeet = "8";
    form.depthInches = "0";
    form.droppersBelowOlivette = "no";
    form.olivetteGramsText = "0.1";
    expect(parseForm(form).ok).toBe(false);
    form.olivetteGramsText = "12.5";
    expect(parseForm(form).ok).toBe(false);
    form.olivetteGramsText = "0.80";
    expect(parseForm(form).ok).toBe(true);
  });

  it("requires a dropper count for bulk plus droppers", () => {
    const form = emptyForm();
    form.dropperCountText = "";
    expect(parseForm(form).ok).toBe(false);
  });

  it("parses a pre-v3 form missing swim fields without throwing", () => {
    const legacy = { ...emptyForm() } as Record<string, unknown>;
    delete legacy.swimFeet;
    delete legacy.swimInches;
    delete legacy.swimMetres;
    legacy.depthFeet = "4";
    legacy.depthInches = "6";
    const normalized = normalizeForm(legacy as unknown as ReturnType<typeof emptyForm>);
    expect(normalized.swimFeet).toBe("4");
    expect(normalized.swimInches).toBe("6");
    expect(() => parseForm(legacy as unknown as ReturnType<typeof emptyForm>)).not.toThrow();
    const parsed = parseForm(legacy as unknown as ReturnType<typeof emptyForm>);
    expect(parsed.ok).toBe(true);
    expect(parsed.swimDepthMm).toBeCloseTo(feetInchesToMm(4, 6), 5);
  });
});

describe("display format", () => {
  it("shows feet and inches by default and metres when toggled", () => {
    expect(formatLength(feetInchesToMm(4, 6), "ft-in")).toBe("4 ft 6 in");
    expect(formatLength(feetInchesToMm(4, 6), "m")).toBe("1.37 m");
  });

  it("uses the decided presentation words and the nudge step in the current unit", () => {
    expect(formatState("cocked", 0, 0)).toBe("Cocked");
    expect(formatState("sitting-high", 0.1, 0)).toContain("Sitting high");
    expect(formatState("sitting-low", 0, 0.02)).toContain("Sitting low");
    expect(nudgeLabel("ft-in")).toBe("0.2 in");
    expect(nudgeLabel("m")).toBe("0.005 m");
  });
});
