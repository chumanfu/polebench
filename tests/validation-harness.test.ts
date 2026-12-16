import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scoreSuggestion, scoreValidationCsv } from "../src/engine/index.js";

const fixture = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../fixtures/validation-set-template.csv"),
  "utf8",
);

describe("validation harness", () => {
  it("reads the template example rows and leaves them out of the pass mark", () => {
    const report = scoreValidationCsv(fixture);
    expect(report.rows.map((row) => row.rigId)).toEqual(["EX-A", "EX-B", "EX-C"]);
    expect(report.rows.every((row) => row.recordStatus === "illustrative")).toBe(true);
    expect(report.rows.every((row) => row.countsTowardPass === false)).toBe(true);
    expect(report.counting).toBe(0);
    expect(report.passRate).toBeNull();
    expect(report.passMarkMet).toBeNull();
  });

  it("scores the shallow and deck illustrative rows", () => {
    const report = scoreValidationCsv(fixture);
    const shallow = report.rows.find((row) => row.rigId === "EX-A");
    const deck = report.rows.find((row) => row.rigId === "EX-B");
    expect(shallow?.suggestedPattern).toBe("bulk-plus-droppers");
    expect(deck?.suggestedPattern).toBe("bulk-plus-droppers");
    expect(["match", "near-match", "miss"]).toContain(shallow?.score.verdict);
    expect(["match", "near-match", "miss"]).toContain(deck?.score.verdict);
    expect(shallow?.recordedTotalG).toBeCloseTo(0.03 + 0.04 + 0.12, 6);
    expect(deck?.recordedTotalG).toBeCloseTo(0.02 + 0.04 + 0.05 + 0.3, 6);
  });

  it("scores the olivette illustrative row with the approved library steps", () => {
    const report = scoreValidationCsv(fixture);
    const deep = report.rows.find((row) => row.rigId === "EX-C");
    expect(deep?.suggestedPattern).toBe("olivette");
    expect(["match", "near-match", "miss"]).toContain(deep?.score.verdict);
    expect(deep?.recordedTotalG).toBeCloseTo(0.04 + 0.06 + 0.1 + 1.25, 6);
  });

  it("scores a counting row as a miss when the pattern differs", () => {
    const score = scoreSuggestion({
      recordedPattern: "strung",
      suggestedPattern: "bulk-plus-droppers",
      recordedTotalG: 0.18,
      suggestedTotalG: 0.18,
    });
    expect(score.verdict).toBe("miss");
    expect(score.reason).toBe("different pattern");
  });

  it("scores match and near match from the chart-step walk", () => {
    expect(
      scoreSuggestion({
        recordedPattern: "bulk and droppers",
        suggestedPattern: "bulk-plus-droppers",
        recordedTotalG: 0.18,
        suggestedTotalG: 0.19,
      }).verdict,
    ).toBe("match");
    expect(
      scoreSuggestion({
        recordedPattern: "bulk and droppers",
        suggestedPattern: "bulk-plus-droppers",
        recordedTotalG: 0.18,
        suggestedTotalG: 0.2,
      }).verdict,
    ).toBe("near-match");
    expect(
      scoreSuggestion({
        recordedPattern: "bulk and droppers",
        suggestedPattern: "bulk-plus-droppers",
        recordedTotalG: 0.18,
        suggestedTotalG: 0.21,
      }).verdict,
    ).toBe("miss");
  });

  it("counts only counting rows toward the 80% pass mark", () => {
    const header = fixture.split("\n")[0];
    const counting = [
      "R01,counting,2026-12-13,dibber,0.20,0.20 g,0.16,0.12,6,F1 pellet,18,barbless,2,0,0.61,shallow,lake,calm,F1,tip dotted,bulk and droppers,No. 11,1,4,No. 11,1,8,No. 8,2,12,,,,,,,,,,counting fixture",
    ].join("\n");
    const report = scoreValidationCsv(`${header}\n${counting}\n`);
    expect(report.counting).toBe(1);
    expect(report.rows[0]?.countsTowardPass).toBe(true);
    expect(report.passRate).not.toBeNull();
  });
});
