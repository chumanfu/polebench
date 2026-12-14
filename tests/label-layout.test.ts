import { describe, expect, it } from "vitest";
import {
  groupShotCallouts,
  labelsOverlap,
  layoutLabels,
} from "../src/app/graphics/label-layout.js";
import type { ShotItem } from "../src/engine/index.js";

function shot(partial: Partial<ShotItem> & Pick<ShotItem, "id" | "positionMm" | "group">): ShotItem {
  return {
    size: "No. 10",
    weightG: 0.04,
    ...partial,
  };
}

describe("label layout", () => {
  it("leaves well-spaced labels on their anchors", () => {
    const placed = layoutLabels(
      [
        { id: "a", anchorY: 40, text: "No. 10", height: 16 },
        { id: "b", anchorY: 120, text: "No. 11", height: 16 },
      ],
      { top: 0, bottom: 200, gap: 6 },
    );
    expect(placed.map((item) => item.labelY)).toEqual([40, 120]);
    expect(labelsOverlap(placed, 6)).toBe(false);
  });

  it("separates labels that would sit on the same point", () => {
    const placed = layoutLabels(
      [
        { id: "a", anchorY: 80, text: "No. 8", height: 16 },
        { id: "b", anchorY: 82, text: "No. 10", height: 16 },
        { id: "c", anchorY: 84, text: "No. 11", height: 16 },
      ],
      { top: 10, bottom: 240, gap: 6 },
    );
    expect(placed).toHaveLength(3);
    expect(labelsOverlap(placed, 6)).toBe(false);
    const ys = placed.map((item) => item.labelY);
    expect(ys[0] ?? 0).toBeLessThan(ys[1] ?? 0);
    expect(ys[1] ?? 0).toBeLessThan(ys[2] ?? 0);
  });

  it("keeps a crowded column inside the drawing and in order", () => {
    const items = Array.from({ length: 8 }, (_, index) => ({
      id: `s${index}`,
      anchorY: 90 + index * 3,
      text: `No. ${8 + (index % 4)}`,
      height: 18,
    }));
    const placed = layoutLabels(items, { top: 20, bottom: 220, gap: 5 });
    expect(labelsOverlap(placed, 5)).toBe(false);
    const first = placed[0];
    const last = placed[placed.length - 1];
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    if (!first || !last) return;
    expect(first.labelY - first.height / 2).toBeGreaterThanOrEqual(20 - 1e-6);
    expect(last.labelY + last.height / 2).toBeLessThanOrEqual(220 + 1e-6);
    for (let i = 1; i < placed.length; i += 1) {
      const prev = placed[i - 1];
      const next = placed[i];
      expect(prev).toBeDefined();
      expect(next).toBeDefined();
      if (!prev || !next) return;
      expect(next.labelY).toBeGreaterThan(prev.labelY);
    }
  });

  it("groups a touching bulk into one label", () => {
    const bulk = [0, 1, 2, 3].map((index) =>
      shot({
        id: `b${index}`,
        group: "bulk",
        size: "No. 8",
        weightG: 0.06,
        positionMm: 300 - index * 8,
      }),
    );
    const dropper = shot({ id: "d1", group: "dropper", size: "No. 10", positionMm: 120 });
    const callouts = groupShotCallouts([...bulk, dropper], (mm) => 400 - mm);
    const bulkCallout = callouts.find((item) => item.text.startsWith("bulk"));
    expect(bulkCallout?.text).toBe("bulk 4 × No. 8");
    expect(bulkCallout?.shotIds).toHaveLength(4);
    expect(callouts.some((item) => item.shotIds.includes("d1") && item.text === "No. 10")).toBe(true);
  });

  it("groups dense same-size droppers and leaves spaced droppers alone", () => {
    const dense = [0, 1, 2, 3].map((index) =>
      shot({
        id: `n${index}`,
        group: "dropper",
        size: "No. 11",
        weightG: 0.03,
        positionMm: 200 - index * 20,
      }),
    );
    const spaced = [
      shot({ id: "a", group: "dropper", size: "No. 10", positionMm: 280 }),
      shot({ id: "b", group: "dropper", size: "No. 10", positionMm: 160 }),
    ];
    const denseCalls = groupShotCallouts(dense, (mm) => mm);
    expect(denseCalls).toHaveLength(1);
    expect(denseCalls[0]?.text).toBe("droppers 4 × No. 11");

    const spacedCalls = groupShotCallouts(spaced, (mm) => mm);
    expect(spacedCalls).toHaveLength(2);
  });

  it("keeps an olivette and its locking shot as separate labels", () => {
    const callouts = groupShotCallouts(
      [
        shot({ id: "up", group: "locking", size: "No. 10", positionMm: 320 }),
        {
          id: "oli",
          group: "olivette",
          olivetteMarkingG: 0.8,
          weightG: 0.8,
          positionMm: 305,
        },
        shot({ id: "down", group: "locking", size: "No. 10", positionMm: 290 }),
      ],
      (mm) => mm,
    );
    expect(callouts.map((item) => item.text)).toEqual([
      "No. 10 lock",
      "olivette 0.80 g",
      "No. 10 lock",
    ]);
  });
});
