import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, applySuggestion, createRig, suggest } from "../src/engine/index.js";
import {
  SHARE_LINK_MAX_CHARS,
  compactShareRig,
  decodeShareHash,
  encodeShareLink,
  encodeSharePayload,
} from "../src/app/lib/share-codec.js";
import { draft } from "./helpers.js";

function sampleRig() {
  const rig = createRig(
    draft({
      name: "Deck 0.4 g",
      notes: { bait: "4 mm pellet", venue: "Peg 12" },
    }),
  );
  const suggestion = suggest(rig);
  return applySuggestion(rig, suggestion);
}

describe("share codec", () => {
  it("round-trips a version-2 rig and keeps the snapshot figures", async () => {
    const rig = sampleRig();
    const encoded = await encodeShareLink(rig, { origin: "https://polebench.example", pathname: "/" });
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    expect(encoded.hash.startsWith("#/r/3.")).toBe(true);
    expect(encoded.url.length).toBeLessThanOrEqual(SHARE_LINK_MAX_CHARS);
    const decoded = await decodeShareHash(encoded.hash);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.formatVersion).toBe(SCHEMA_VERSION);
    expect(decoded.rig.name).toBe("Deck 0.4 g");
    expect(decoded.rig.float.capacityG).toBe(rig.float.capacityG);
    expect(decoded.rig.allowanceG).toBe(rig.allowanceG);
    expect(decoded.rig.shotScaleId).toBe(rig.shotScaleId);
    expect(decoded.rig.shot.map((item) => [item.id, item.size, item.weightG, item.positionMm])).toEqual(
      rig.shot.map((item) => [item.id, item.size, item.weightG, item.positionMm]),
    );
    expect(decoded.rig.schemaVersion).toBe(3);
    expect(decoded.rig.swimDepthMm).toBe(rig.swimDepthMm);
    expect(decoded.rig.suggestedShot?.length).toBe(rig.shot.length);
    expect(decoded.rig.createdAt).toBeUndefined();
    expect(decoded.rig.updatedAt).toBeUndefined();
    expect(decoded.rig.notes).toBeUndefined();
  });

  it("omits notes by default and includes them only when asked", async () => {
    const rig = sampleRig();
    expect(compactShareRig(rig, false).notes).toBeUndefined();
    expect(compactShareRig(rig, true).notes).toEqual({ bait: "4 mm pellet", venue: "Peg 12" });

    const without = await decodeShareHash(`#/r/${await encodeSharePayload(rig, false)}`);
    const withNotes = await decodeShareHash(`#/r/${await encodeSharePayload(rig, true)}`);
    expect(without.ok && without.rig.notes).toBeUndefined();
    expect(withNotes.ok && withNotes.rig.notes).toEqual({ bait: "4 mm pellet", venue: "Peg 12" });
  });

  it("rejects a truncated hash and shows no rig", async () => {
    const rig = sampleRig();
    const payload = await encodeSharePayload(rig, false);
    const truncated = `#/r/${payload.slice(0, Math.max(4, payload.length - 12))}`;
    const decoded = await decodeShareHash(truncated);
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.error).toBe("damaged");
    expect(decoded.message).toMatch(/damaged|No rig was opened/);
  });

  it("opens a version-1 share link after migrating the rig", async () => {
    const rig = sampleRig();
    const compact = { ...compactShareRig(rig, false), v: 1 };
    delete (compact as { ss?: unknown }).ss;
    delete (compact as { mo?: unknown }).mo;
    const encodedJson = new TextEncoder().encode(JSON.stringify(compact));
    const jsonBytes = new Uint8Array(encodedJson.byteLength);
    jsonBytes.set(encodedJson);
    const stream = new Blob([jsonBytes.buffer]).stream().pipeThrough(new CompressionStream("deflate"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const payload = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    const decoded = await decodeShareHash(`#/r/1.${payload}`);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.formatVersion).toBe(1);
    expect(decoded.rig.schemaVersion).toBe(3);
    expect(decoded.rig.swimDepthMm).toBe(rig.depthMm);
    expect(decoded.rig.shot.map((item) => item.positionMm)).toEqual(rig.shot.map((item) => item.positionMm));
  });

  it("round-trips an edited shot position and the manual override", async () => {
    const rig = sampleRig();
    const edited = {
      ...rig,
      pattern: "edited" as const,
      manualOverride: true,
      shot: rig.shot.map((item, index) => (index === 0 ? { ...item, positionMm: item.positionMm + 12 } : item)),
    };
    const decoded = await decodeShareHash(`#/r/${await encodeSharePayload(edited, false)}`);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.rig.manualOverride).toBe(true);
    expect(decoded.rig.pattern).toBe("edited");
    expect(decoded.rig.shot[0]?.positionMm).toBeCloseTo((rig.shot[0]?.positionMm ?? 0) + 12, 5);
    expect(decoded.rig.suggestedShot?.[0]?.positionMm).toBe(rig.shot[0]?.positionMm);
  });

  it("rejects schema version 4 on a version-3 app", async () => {
    const decoded = await decodeShareHash("#/r/4.abcd");
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.error).toBe("newer-schema");
    expect(decoded.message).toMatch(/newer PoleBench/);
  });

  it("rejects a payload whose inner schema is newer", async () => {
    const rig = sampleRig();
    const compact = compactShareRig(rig, false);
    const json = JSON.stringify({ ...compact, v: 4 });
    const encodedJson = new TextEncoder().encode(json);
    const jsonBytes = new Uint8Array(encodedJson.byteLength);
    jsonBytes.set(encodedJson);
    const stream = new Blob([jsonBytes.buffer]).stream().pipeThrough(new CompressionStream("deflate"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const payload = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    const decoded = await decodeShareHash(`#/r/3.${payload}`);
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.error).toBe("newer-schema");
  });

  it("refuses a link above the length cap so the image can be offered", async () => {
    const rig = sampleRig();
    let noise = "";
    let state = 123456789;
    for (let i = 0; i < 6000; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      noise += String.fromCharCode(33 + (state % 90));
    }
    const bulky = { ...rig, notes: { bait: noise, venue: noise } };
    const encoded = await encodeShareLink(bulky, {
      includeNotes: true,
      origin: "https://polebench.example",
      pathname: "/",
    });
    expect(encoded.ok).toBe(false);
    if (encoded.ok) return;
    expect(encoded.error).toBe("too-long");
    expect(encoded.length).toBeGreaterThan(SHARE_LINK_MAX_CHARS);
    expect(encoded.message).toMatch(/image/);
  });

  it("rejects a decoded rig outside the limits", async () => {
    const rig = sampleRig();
    const compact = compactShareRig({ ...rig, float: { ...rig.float, capacityG: 0 } }, false);
    const json = JSON.stringify(compact);
    const encodedJson = new TextEncoder().encode(json);
    const jsonBytes = new Uint8Array(encodedJson.byteLength);
    jsonBytes.set(encodedJson);
    const stream = new Blob([jsonBytes.buffer]).stream().pipeThrough(new CompressionStream("deflate"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const payload = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    const decoded = await decodeShareHash(`#/r/3.${payload}`);
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.error).toBe("invalid-rig");
  });
});
