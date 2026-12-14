import { describe, expect, it } from "vitest";
import { REMOVE_GAP_PX, REMOVE_SIZE_PX, removeButtonBox } from "../src/app/graphics/remove-button.js";

describe("remove button placement", () => {
  it("sits to the right of a short label with a gap", () => {
    const box = removeButtonBox({
      labelRight: 180,
      labelCenterY: 120,
      minLeft: 0,
      maxRight: 360,
      minTop: 0,
      maxBottom: 800,
    });
    expect(box.left).toBe(180 + REMOVE_GAP_PX);
    expect(box.left).toBeGreaterThanOrEqual(180 + REMOVE_GAP_PX);
    expect(box.top).toBe(120 - REMOVE_SIZE_PX / 2);
  });

  it("stays inside the right edge when a long label is near the edge", () => {
    const box = removeButtonBox({
      labelRight: 340,
      labelCenterY: 200,
      minLeft: 0,
      maxRight: 358,
      minTop: 0,
      maxBottom: 800,
    });
    expect(box.left + REMOVE_SIZE_PX).toBeLessThanOrEqual(358);
    expect(box.left).toBeGreaterThanOrEqual(0);
  });

  it("keeps the control inside the vertical bounds", () => {
    const box = removeButtonBox({
      labelRight: 120,
      labelCenterY: 8,
      minLeft: 0,
      maxRight: 360,
      minTop: 0,
      maxBottom: 400,
    });
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.top + REMOVE_SIZE_PX).toBeLessThanOrEqual(400);
  });
});
