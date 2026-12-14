<script lang="ts">
  import { deleteSavedRig, duplicateSavedRig, renameSavedRig } from "../lib/persist";
  import type { BuilderSession, SavedRigRecord } from "../lib/session";
  import { formatLength, patternLabel } from "../lib/format";

  let {
    session,
    saved,
    canContinue,
    canInstall,
    onNew,
    onContinue,
    onOpen,
    onLibraryChanged,
    onRenamed,
    onDuplicated,
    onDeleted,
    onInstall,
  }: {
    session: BuilderSession;
    saved: SavedRigRecord[];
    canContinue: boolean;
    canInstall: boolean;
    onNew: () => void;
    onContinue: () => void;
    onOpen: (record: SavedRigRecord) => void;
    onLibraryChanged: () => Promise<void> | void;
    onRenamed: (id: string, name: string) => void;
    onDuplicated: (record: SavedRigRecord) => void;
    onDeleted: (id: string) => void;
    onInstall: () => void;
  } = $props();

  let pendingDelete = $state<string | null>(null);
  let renamingId = $state<string | null>(null);
  let renameText = $state("");
  let libraryMessage = $state<string | null>(null);

  function startRename(record: SavedRigRecord) {
    pendingDelete = null;
    renamingId = record.id;
    renameText = record.name;
    libraryMessage = null;
  }

  async function confirmRename(id: string) {
    try {
      const record = await renameSavedRig(id, renameText);
      renamingId = null;
      libraryMessage = `Renamed to ${record.name}.`;
      onRenamed(record.id, record.name);
      await onLibraryChanged();
    } catch {
      libraryMessage = "The rig was not renamed.";
    }
  }

  async function duplicate(id: string) {
    pendingDelete = null;
    renamingId = null;
    try {
      const record = await duplicateSavedRig(id);
      libraryMessage = `Duplicated as ${record.name}.`;
      onDuplicated(record);
      await onLibraryChanged();
    } catch {
      libraryMessage = "The rig was not duplicated.";
    }
  }

  async function confirmDelete(id: string) {
    try {
      await deleteSavedRig(id);
      pendingDelete = null;
      libraryMessage = "Saved rig deleted.";
      onDeleted(id);
      await onLibraryChanged();
    } catch {
      libraryMessage = "The rig was not deleted.";
    }
  }
</script>

<section class="card stack">
  <h2>Start</h2>
  <p>Build a rig on this device. No account is needed.</p>
  <button class="primary" type="button" onclick={onNew}>New rig</button>
  <button type="button" disabled={!canContinue} onclick={onContinue}>Continue the rig in progress</button>
  {#if canInstall}
    <button type="button" onclick={onInstall}>Install PoleBench</button>
  {:else}
    <p class="muted">Installing is optional. The builder also works in the browser.</p>
  {/if}
</section>

<section class="card stack">
  <h2>Saved rigs</h2>
  {#if libraryMessage}
    <p class={libraryMessage.includes("not") ? "error" : "ok"}>{libraryMessage}</p>
  {/if}
  {#if saved.length === 0}
    <p class="muted">No saved rigs on this device yet.</p>
  {:else}
    {#each saved as record (record.id)}
      <article class="shot-item stack">
        <strong>{record.name}</strong>
        <p class="muted">
          {patternLabel(record.rig.pattern)} · {record.rig.float.capacityG} g ·
          {formatLength(record.rig.depthMm, session.form.displayUnit)}
        </p>
        {#if renamingId === record.id}
          <label>
            New name
            <input bind:value={renameText} />
          </label>
          <div class="row">
            <button class="primary" type="button" onclick={() => confirmRename(record.id)}>Save name</button>
            <button type="button" onclick={() => (renamingId = null)}>Cancel</button>
          </div>
        {:else if pendingDelete === record.id}
          <p class="warn">Delete {record.name}? This cannot be undone on this device.</p>
          <div class="row">
            <button type="button" onclick={() => confirmDelete(record.id)}>Confirm delete</button>
            <button type="button" onclick={() => (pendingDelete = null)}>Keep</button>
          </div>
        {:else}
          <div class="row">
            <button type="button" onclick={() => onOpen(record)}>Open</button>
            <button type="button" onclick={() => startRename(record)}>Rename</button>
            <button type="button" onclick={() => duplicate(record.id)}>Duplicate</button>
            <button type="button" onclick={() => { pendingDelete = record.id; renamingId = null; }}>Delete</button>
          </div>
        {/if}
      </article>
    {/each}
  {/if}
</section>
