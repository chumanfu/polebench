import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { emptyForm } from "../src/app/lib/form.js";
import { deleteSavedRig, listSavedRigs, loadSession, saveNamedRig, saveSession } from "../src/app/lib/persist.js";
import { createSession, startNewRig, suggestFromForm, updateForm } from "../src/app/lib/session.js";

describe("local persistence", () => {
  beforeEach(async () => {
    indexedDB.deleteDatabase("polebench");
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
});
