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
  <p class="banner">Read-only shared rig. You can copy it into a local rig.</p>
  <dl class="facts">
    <div>
      <dt>Float</dt>
      <dd>{formatGrams(rig.float.capacityG, 3)}{#if rig.float.rating} · {rig.float.rating}{/if}</dd>
    </div>
    <div>
      <dt>Pattern</dt>
      <dd>{patternLabel(rig.pattern)}</dd>
    </div>
    <div>
      <dt>Mainline</dt>
      <dd>{rig.mainline.diameterMm} mm</dd>
    </div>
    <div>
      <dt>Hooklength</dt>
      <dd>{formatLength(rig.hooklength.lengthMm, rig.displayUnit)} of {rig.hooklength.line.diameterMm} mm</dd>
    </div>
    <div>
      <dt>Hook</dt>
      <dd>{rig.hook.size}{#if rig.hook.pattern} · {rig.hook.pattern}{/if} · {rig.hook.barb}</dd>
    </div>
    <div>
      <dt>Swim depth</dt>
      <dd>{formatLength(rig.swimDepthMm, rig.displayUnit)}</dd>
      <dt>Main line depth</dt>
      <dd>{formatLength(rig.depthMm - rig.hooklength.lengthMm, rig.displayUnit)}</dd>
      <dt>Total fishing length</dt>
      <dd>{formatLength(rig.depthMm, rig.displayUnit)}</dd>
    </div>
    <div>
      <dt>Shot budget</dt>
      <dd>{formatGrams(budgetFor(rig.float.capacityG, rig.allowanceG), 3)}</dd>
    </div>
    <div>
      <dt>Shot total</dt>
      <dd>{formatGrams(buoyancy.shotTotalG, 3)}</dd>
    </div>
  </dl>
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
  <p class="muted">Still water. The float cocks to the shot on this rig, then settles.</p>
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
