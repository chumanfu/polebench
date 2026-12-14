import { describe, expect, it } from "vitest";
import { UPDATE_AVAILABLE, UPDATE_CHECK_MS, UPDATE_RELOAD } from "../src/app/lib/pwa-copy.js";

describe("PWA update copy", () => {
  it("tells the angler that a reload takes the new app", () => {
    expect(UPDATE_AVAILABLE).toBe("Update available. Reload to use the new PoleBench.");
    expect(UPDATE_RELOAD).toBe("Reload");
    expect(UPDATE_CHECK_MS).toBe(60_000);
  });
});
