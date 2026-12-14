import { describe, expect, it } from "vitest";
import { checkBuoyancy } from "../src/engine/index.js";
import { floatProfile } from "../src/app/graphics/float-profile.js";
import { presentationWaterline } from "../src/app/graphics/rig-geometry.js";

describe("float profile", () => {
  it("draws a slim library float as a long narrow body with a long bristle", () => {
    const profile = floatProfile({
      source: "library",
      libraryId: "F11",
      capacityG: 0.4,
      shape: "Slim or pencil float",
    });
    expect(profile.family).toBe("slim-f1");
    expect(profile.widthRatio).toBeLessThan(0.28);
    expect(profile.bristleRatio).toBeGreaterThan(0.85);
    expect(profile.stemRatio).toBeGreaterThan(2);
    expect(profile.bristleColour).toBe("orange");
  });

  it("uses a lime tip for a fine silver float and a fat tip for a dibber", () => {
    const roach = floatProfile({ source: "library", libraryId: "F28", capacityG: 0.2 });
    const dibber = floatProfile({ source: "library", libraryId: "F02", capacityG: 0.2 });
    expect(roach.family).toBe("roach");
    expect(roach.bristleColour).toBe("lime");
    expect(dibber.family).toBe("dibber");
    expect(dibber.bristleThickness).toBeGreaterThan(roach.bristleThickness);
  });

  it("shows only a short tip when the float is cocked", () => {
    const buoyancy = checkBuoyancy(
      [{ id: "s", size: "No. 8", weightG: 0.38, positionMm: 200, group: "bulk" }],
      0.4,
      0.02,
    );
    const tip = presentationWaterline(buoyancy.state, buoyancy, 100, 110);
    expect(buoyancy.state).toBe("cocked");
    expect(tip).toBeGreaterThan(0);
    expect(tip).toBeLessThan(50);
  });
});
