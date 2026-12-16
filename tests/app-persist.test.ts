import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { emptyForm, parseForm } from "../src/app/lib/form.js";
import {
  deleteSavedRig,
  duplicateSavedRig,
  listSavedRigs,
  loadSession,
  renameSavedRig,
  saveAsNamedRig,
  saveCopiedRig,
  saveNamedRig,
  saveSession,
} from "../src/app/lib/persist.js";
import { createSession, markSaved, startNewRig, suggestFromForm, updateForm } from "../src/app/lib/session.js";

describe("local persistence", () => {
  beforeEach(async () => {
    indexedDB.deleteDatabase("polebench");
  });

  it("loads a pre-v3 session that lacks swim form fields without crashing", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const legacyForm = { ...session.form } as Record<string, unknown>;
    delete legacyForm.swimFeet;
    delete legacyForm.swimInches;
    delete legacyForm.swimMetres;
    const legacyRig = session.rig
      ? (() => {
          const row = { ...session.rig, schemaVersion: 2 } as Record<string, unknown>;
          delete row.swimDepthMm;
          return row;
        })()
      : null;
    await saveSession({
      ...session,
      form: legacyForm as unknown as typeof session.form,
      rig: legacyRig as unknown as typeof session.rig,
    });

    const loaded = await loadSession();
    expect(loaded).not.toBeNull();
    expect(loaded?.form.swimFeet).toBeDefined();
    expect(loaded?.form.swimInches).toBeDefined();
    expect(loaded?.form.swimMetres).toBeDefined();
    expect(loaded?.rig?.swimDepthMm).toBe(loaded?.rig?.depthMm);
    expect(() => parseForm(loaded!.form)).not.toThrow();
    expect(parseForm(loaded!.form).ok).toBe(true);
  });

  it("keeps the rig in progress and can save, list, open and delete a named rig", async () => {
    const form = emptyForm();
    const session = suggestFromForm(updateForm(startNewRig(createSession()), form));
    await saveSession(session);
    const loaded = await loadSession();
    expect(loaded?.rig?.shot.length).toBe(session.rig?.shot.length);
    expect(loaded?.screen).toBe("result");

    const saved = await saveNamedRig(session, "Deck 0.4 g");
    expect(saved.name).toBe("Deck 0.4 g");
    const listed = await listSavedRigs();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(saved.id);

    await deleteSavedRig(saved.id);
    expect(await listSavedRigs()).toHaveLength(0);
  });

  it("renames a saved rig without changing its id or shot snapshot", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const saved = await saveNamedRig(session, "Deck 0.4 g");
    const renamed = await renameSavedRig(saved.id, "Canal deck");
    expect(renamed.id).toBe(saved.id);
    expect(renamed.name).toBe("Canal deck");
    expect(renamed.rig.name).toBe("Canal deck");
    expect(renamed.rig.shot).toEqual(saved.rig.shot);
    const listed = await listSavedRigs();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe("Canal deck");
  });

  it("duplicates a saved rig under a new id and leaves the original", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const saved = await saveNamedRig(session, "Deck 0.4 g");
    const copy = await duplicateSavedRig(saved.id);
    expect(copy.id).not.toBe(saved.id);
    expect(copy.name).toBe("Deck 0.4 g copy");
    expect(copy.rig.shot).toEqual(saved.rig.shot);
    expect(copy.rig.allowanceG).toBe(saved.rig.allowanceG);
    expect(copy.rig.shotScaleId).toBe(saved.rig.shotScaleId);
    const listed = await listSavedRigs();
    expect(listed).toHaveLength(2);
    expect(listed.some((row) => row.id === saved.id && row.name === "Deck 0.4 g")).toBe(true);
  });

  it("save-as writes a second rig and leaves the opened save unchanged", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const first = await saveNamedRig(session, "Original deck");
    const opened = markSaved(session, first.id, first.name);
    const edited = {
      ...opened,
      rig: opened.rig ? { ...opened.rig, depthMm: opened.rig.depthMm, name: "Edited deck" } : null,
    };
    const second = await saveAsNamedRig(edited, "Edited copy");
    expect(second.id).not.toBe(first.id);
    expect(second.name).toBe("Edited copy");
    const listed = await listSavedRigs();
    expect(listed).toHaveLength(2);
    const original = listed.find((row) => row.id === first.id);
    expect(original?.name).toBe("Original deck");
    expect(original?.rig.name).toBe("Original deck");
  });

  it("migrates a version-1 saved rig when the library is listed", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const saved = await saveNamedRig(session, "Legacy deck");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("polebench", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("rigs", "readwrite");
      const legacy = {
        ...saved,
        rig: { ...saved.rig, schemaVersion: 1, pattern: "edited" },
      };
      delete (legacy.rig as { suggestedShot?: unknown }).suggestedShot;
      delete (legacy.rig as { manualOverride?: unknown }).manualOverride;
      delete (legacy.rig as { swimDepthMm?: unknown }).swimDepthMm;
      tx.objectStore("rigs").put(legacy);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const listed = await listSavedRigs();
    expect(listed[0]?.rig.schemaVersion).toBe(3);
    expect(listed[0]?.rig.swimDepthMm).toBe(listed[0]?.rig.depthMm);
    expect(listed[0]?.rig.manualOverride).toBe(true);
    expect(listed[0]?.rig.shot.length).toBe(saved.rig.shot.length);
  });

  it("copies a shared rig under a new local id", async () => {
    const session = suggestFromForm(updateForm(startNewRig(createSession()), emptyForm()));
    const saved = await saveNamedRig(session, "Shared deck");
    const copy = await saveCopiedRig(saved.rig);
    expect(copy.id).not.toBe(saved.id);
    expect(copy.name).toBe("Shared deck");
    expect(copy.rig.shot).toEqual(saved.rig.shot);
    expect(await listSavedRigs()).toHaveLength(2);
  });
});
