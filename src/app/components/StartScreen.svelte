<script lang="ts">
  import { deleteSavedRig } from "../lib/persist";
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
    onDeleted: () => Promise<void> | void;
    onInstall: () => void;
  } = $props();

  let pendingDelete = $state<string | null>(null);

  async function confirmDelete(id: string) {
    await deleteSavedRig(id);
    pendingDelete = null;
    await onDeleted();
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
        <div class="row">
          <button type="button" onclick={() => onOpen(record)}>Open</button>
          {#if pendingDelete === record.id}
            <button type="button" onclick={() => confirmDelete(record.id)}>Confirm delete</button>
            <button type="button" onclick={() => (pendingDelete = null)}>Keep</button>
          {:else}
            <button type="button" onclick={() => (pendingDelete = record.id)}>Delete</button>
          {/if}
        </div>
      </article>
    {/each}
  {/if}
</section>
