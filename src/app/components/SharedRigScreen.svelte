<script lang="ts">
  import { budgetFor, checkBuoyancy, type Rig } from "../../engine/index";
  import { formatGrams, formatLength, formatState, patternLabel, shotLabel } from "../lib/format";
  import { saveCopiedRig } from "../lib/persist";
  import { displayShareName } from "../lib/share-codec";
  import type { SavedRigRecord } from "../lib/session";
  import RigDiagram from "./RigDiagram.svelte";
  import WaterAnimation from "./WaterAnimation.svelte";

  let {
    rig,
    onCopied,
    onOpenCopy,
    onClose,
  }: {
    rig: Rig;
    onCopied: () => Promise<void> | void;
    onOpenCopy: (record: SavedRigRecord) => void;
    onClose: () => void;
  } = $props();

  const buoyancy = $derived(checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG));
  const title = $derived(displayShareName(rig.name));
  let copyMessage = $state<string | null>(null);
  let copied = $state<SavedRigRecord | null>(null);

  async function copyLocal() {
    try {
      const record = await saveCopiedRig(rig);
      copied = record;
      copyMessage = `Copied to this device as ${record.name}. The shared link is unchanged.`;
      await onCopied();
    } catch {
      copyMessage = "The shared rig was not copied.";
    }
  }
</script>

<section class="card stack">
  <p class="screen-kicker">Shared rig</p>
  <h2>{title}</h2>
  <p class="banner">Read-only shared rig. You can copy it into a local rig. No account is needed.</p>
  <p>
    Float {formatGrams(rig.float.capacityG, 3)}
    {#if rig.float.rating} · rating {rig.float.rating}{/if}
  </p>
  <p>Mainline {rig.mainline.diameterMm} mm</p>
  <p>Hooklength {formatLength(rig.hooklength.lengthMm, rig.displayUnit)} of {rig.hooklength.line.diameterMm} mm</p>
  <p>Hook {rig.hook.size}{#if rig.hook.pattern} · {rig.hook.pattern}{/if} · {rig.hook.barb}</p>
  <p>Depth {formatLength(rig.depthMm, rig.displayUnit)}</p>
  <p>Pattern {patternLabel(rig.pattern)}</p>
  <p>Allowance {formatGrams(rig.allowanceG, 3)} · shot budget {formatGrams(budgetFor(rig.float.capacityG, rig.allowanceG), 3)}</p>
  <p>Shot total {formatGrams(buoyancy.shotTotalG, 3)}</p>
  <p class={buoyancy.state === "cocked" ? "ok" : "warn"}>
    {formatState(buoyancy.state, buoyancy.gramsShortG, buoyancy.gramsOverG)}
  </p>
  {#if rig.notes?.bait}
    <p>Bait: {rig.notes.bait}</p>
  {/if}
  {#if rig.notes?.venue}
    <p>Venue: {rig.notes.venue}</p>
  {/if}
</section>

<section class="card stack">
  <h2>Drawing</h2>
  <p class="muted">Side-on view of the shared rig. Shot cannot be moved here.</p>
  <RigDiagram {rig} />
</section>

<section class="card stack">
  <h2>Presentation</h2>
  <p class="muted">Still water. Bite buttons are examples, and they do not change the shared rig.</p>
  <WaterAnimation {rig} />
</section>

<section class="card stack">
  <h2>Shot on the rig</h2>
  <ul class="shot-list">
    {#each [...rig.shot].sort((a, b) => b.positionMm - a.positionMm) as shot (shot.id)}
      <li class="shot-item">
        <strong>{shotLabel(shot.size, shot.olivetteMarkingG)}</strong>
        <p>{formatLength(shot.positionMm, rig.displayUnit)} from the hook · {shot.group} · {formatGrams(shot.weightG, 3)}</p>
      </li>
    {/each}
  </ul>
</section>

<section class="card stack">
  <h2>Keep a local copy</h2>
  {#if copyMessage}
    <p class={copyMessage.includes("not") ? "error" : "ok"}>{copyMessage}</p>
  {/if}
  <button class="primary" type="button" onclick={copyLocal}>Copy to this device</button>
  {#if copied}
    <button type="button" onclick={() => copied && onOpenCopy(copied)}>Open the local copy</button>
  {/if}
  <button type="button" onclick={onClose}>Back to PoleBench</button>
</section>
