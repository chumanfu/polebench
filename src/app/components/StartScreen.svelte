<script lang="ts">
  import { deleteSavedRig, duplicateSavedRig, renameSavedRig } from "../lib/persist";
  import type { BuilderSession, SavedRigRecord } from "../lib/session";
  import { formatLength, patternLabel } from "../lib/format";
  import { galleryRigs } from "../graphics/gallery-rigs";
  import LogoMark from "./LogoMark.svelte";
  import Wordmark from "./Wordmark.svelte";
  import RigDiagram from "./RigDiagram.svelte";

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
  const preview = galleryRigs()[0]?.rig;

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

<section class="hero">
  <div class="hero-copy">
    <div class="hero-mark">
      <LogoMark size={72} />
      <Wordmark />
    </div>
    <p class="eyebrow">Pole rigs and shotting</p>
    <h2>Plan the shotting before you sit down.</h2>
    <p class="lede">Describe a still-water pole rig. PoleBench suggests the shot to cock the float, then you adjust it and watch how it sits.</p>
    <div class="hero-actions">
      <button class="primary" type="button" onclick={onNew}>Build a rig</button>
      {#if canContinue}
        <button type="button" onclick={onContinue}>Continue the rig in progress</button>
      {/if}
      <a class="text-link" href="#saved-rigs">Saved rigs</a>
    </div>
    {#if canInstall}
      <button type="button" onclick={onInstall}>Install PoleBench</button>
    {:else}
      <p class="muted">Installing is optional. The builder also works in the browser, and offline after the first load.</p>
    {/if}
  </div>
  {#if preview}
    <div class="taste card">
      <p class="screen-kicker">The drawing</p>
      <h3>Side-on, shot measured from the hook</h3>
      <RigDiagram rig={preview} />
    </div>
  {/if}
</section>

<section class="card stack">
  <p class="screen-kicker">How it works</p>
  <h2>Three steps on the bank or at home</h2>
  <div class="how-grid">
    <div class="how-step">
      <strong>1</strong>
      <div>
        <h3>Describe the rig</h3>
        <p class="muted">Float capacity, line, hooklength, hook and depth, in feet and inches or metres.</p>
      </div>
    </div>
    <div class="how-step">
      <strong>2</strong>
      <div>
        <h3>Get a suggestion</h3>
        <p class="muted">Pick bulk plus droppers, bulk only, strung, olivette or locking shot. The app shots that pattern.</p>
      </div>
    </div>
    <div class="how-step">
      <strong>3</strong>
      <div>
        <h3>Adjust and save</h3>
        <p class="muted">Move shot, watch the still-water presentation, then save or share. No account is needed.</p>
      </div>
    </div>
  </div>
</section>

<section class="card stack" id="saved-rigs">
  <p class="screen-kicker">On this device</p>
  <h2>Saved rigs</h2>
  {#if libraryMessage}
    <p class={libraryMessage.includes("not") ? "error" : "ok"}>{libraryMessage}</p>
  {/if}
  {#if saved.length === 0}
    <p class="muted">No saved rigs on this device yet. Build a rig, then save it from the result screen.</p>
    <button class="primary" type="button" onclick={onNew}>Build a rig</button>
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
