import { describe, expect, it } from "vitest";
import { hookExtent, hookShape, hookSizeScale } from "../src/app/graphics/hook-profile.js";

describe("hook profile", () => {
  it("draws size 12 larger than 16, and 16 larger than 20", () => {
    expect(hookSizeScale(12)).toBeGreaterThan(hookSizeScale(16));
    expect(hookSizeScale(16)).toBeGreaterThan(hookSizeScale(20));
    expect(hookSizeScale(12) / hookSizeScale(20)).toBeGreaterThan(1.4);
  });

  it("maps the library groups to distinct shapes", () => {
    expect(hookShape({ libraryId: "light-wide-gape" }).shape).toBe("round-wide");
    expect(hookShape({ libraryId: "fine-pellet" }).shape).toBe("pellet");
    expect(hookShape({ libraryId: "fine-silver" }).shape).toBe("long-fine");
    expect(hookShape({ libraryId: "margin" }).shape).toBe("margin");
    expect(hookShape({ libraryId: "paste" }).shape).toBe("paste");
    expect(hookShape({ libraryId: "strong-wide-gape" }).shape).toBe("wide-strong");
    expect(hookShape({ libraryId: "hair" }).shape).toBe("hair-eyed");
    const shapes = ["light-wide-gape", "fine-pellet", "fine-silver", "strong-wide-gape", "margin", "paste", "hair"].map(
      (libraryId) => hookShape({ libraryId }).shape,
    );
    expect(new Set(shapes).size).toBe(shapes.length);
    expect(hookShape({ libraryId: "hair" }).end).toBe("eye");
    expect(hookShape({ libraryId: "light-wide-gape" }).end).toBe("spade");
  });

  it("reads a named pattern when the hook is manual", () => {
    expect(hookShape({ pattern: "Guru QM1" }).shape).toBe("swept");
    expect(hookShape({ pattern: "F1 Maggot" }).shape).toBe("long-fine");
    expect(hookShape({ pattern: "Guru QM1" }).finish).toBe("grey");
    expect(hookShape({ pattern: "Pole Special" }).finish).toBe("bronze");
    expect(hookShape({ pattern: "Pellet Waggler" }).shape).toBe("pellet");
    expect(hookShape({ pattern: "X-Strong" }).shape).toBe("wide-strong");
  });

  it("keeps a long-shank hook taller than a pellet hook of the same size", () => {
    const pellet = hookShape({ libraryId: "fine-pellet" });
    const silver = hookShape({ libraryId: "fine-silver" });
    expect(hookExtent(silver, 16)).toBeGreaterThan(hookExtent(pellet, 16));
  });
});
