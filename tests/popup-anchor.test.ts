import { describe, expect, it } from "vitest";
import { placePopupBox } from "../src/app/graphics/popup-anchor.js";

describe("placePopupBox", () => {
  it("keeps the panel inside a narrow host", () => {
    const box = placePopupBox({
      anchorLeft: 280,
      anchorTop: 40,
      width: 220,
      height: 180,
      hostWidth: 312,
      hostHeight: 500,
    });
    expect(box.left + 220).toBeLessThanOrEqual(312);
    expect(box.left).toBeGreaterThanOrEqual(4);
    expect(box.top).toBeGreaterThanOrEqual(4);
  });

  it("honours a comfortable anchor when there is room", () => {
    const box = placePopupBox({
      anchorLeft: 40,
      anchorTop: 80,
      width: 200,
      height: 160,
      hostWidth: 600,
      hostHeight: 800,
    });
    expect(box).toEqual({ left: 40, top: 80 });
  });
});
