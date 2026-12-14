<script lang="ts">
  import { SHOT_SIZES, budgetFor, feetInchesToMm, metresToMm } from "../../engine/index";
  import { formatGrams, formatLength, formatState, nudgeLabel, patternLabel, shotLabel } from "../lib/format";
  import { saveAsNamedRig, saveNamedRig } from "../lib/persist";
  import {
    addShotToRig,
    cancelSuggestAgain,
    confirmSuggestAgain,
    goToInputs,
    goToStart,
    markSaved,
    moveShotOnRig,
    nudgeShot,
    redo,
    removeShotFromRig,
    requestSuggestAgain,
    resizeShot,
    setHooklength,
    setOlivetteGrams,
    undo,
    type BuilderSession,
  } from "../lib/session";
  import RigDiagram from "./RigDiagram.svelte";
  import WaterAnimation from "./WaterAnimation.svelte";

  let {
    session,
    onChange,
    onSaved,
  }: {
    session: BuilderSession;
    onChange: (session: BuilderSession) => void;
    onSaved: () => Promise<void> | void;
  } = $props();

  const rig = $derived(session.rig);
  const buoyancy = $derived(session.buoyancy);
  let addSize = $state<(typeof SHOT_SIZES)[number]>("No. 10");
  let addFeet = $state("0");
  let addInches = $state("4");
  let addMetres = $state("0.102");
  let hookFeet = $state("0");
  let hookInches = $state("4");
  let hookMetres = $state("0.102");
  let olivetteText = $state("");
  let saveName = $state("");
  let saveAsName = $state("");
  const editingSaved = $derived(session.savedId !== null);

  $effect(() => {
    if (!rig) return;
    saveName = rig.name ?? session.form.name;
    if (!saveAsName) saveAsName = saveName ? `${saveName} copy` : "";
    const olivette = rig.shot.find((item) => item.group === "olivette");
    olivetteText = olivette?.olivetteMarkingG !== undefined ? String(olivette.olivetteMarkingG) : "";
  });

  function addPositionMm(): number {
    if (!rig) return 0;
    return rig.displayUnit === "m" ? metresToMm(Number(addMetres)) : feetInchesToMm(Number(addFeet) || 0, Number(addInches) || 0);
  }

  function hooklengthMm(): number {
    if (!rig) return 0;
    return rig.displayUnit === "m" ? metresToMm(Number(hookMetres)) : feetInchesToMm(Number(hookFeet) || 0, Number(hookInches) || 0);
  }

  async function save() {
    if (!rig) return;
    try {
      const record = await saveNamedRig(session, saveName);
      onChange(markSaved(session, record.id, record.name));
      await onSaved();
    } catch {
      onChange({ ...session, message: "The rig was not saved." });
    }
  }

  async function saveAs() {
    if (!rig) return;
    try {
      const record = await saveAsNamedRig(session, saveAsName || saveName);
      onChange({
        ...markSaved(session, record.id, record.name),
        message: "Saved as a new rig on this device. The earlier save is unchanged.",
      });
      saveAsName = `${record.name} copy`;
      await onSaved();
    } catch {
      onChange({ ...session, message: "The rig was not saved." });
    }
  }
</script>

{#if rig && buoyancy}
  <section class="card stack">
    <h2>Suggestion</h2>
    <p>
      Float {formatGrams(rig.float.capacityG, 3)}
      {#if rig.float.rating} · rating {rig.float.rating}{/if}
    </p>
    <p>Allowance {formatGrams(rig.allowanceG, 3)} · shot budget {formatGrams(budgetFor(rig.float.capacityG, rig.allowanceG), 3)}</p>
    <p>Pattern {patternLabel(rig.pattern)}</p>
    <p>Shot total {formatGrams(buoyancy.shotTotalG, 3)} of {formatGrams(budgetFor(rig.float.capacityG, rig.allowanceG), 3)}</p>
    {#if session.suggestion}
      <p>Remainder {formatGrams(session.suggestion.remainderG, 3)}</p>
    {:else}
      <p>Remainder {formatGrams(Math.max(0, budgetFor(rig.float.capacityG, rig.allowanceG) - buoyancy.shotTotalG), 3)}</p>
    {/if}
    <p class={buoyancy.state === "cocked" ? "ok" : "warn"}>
      {formatState(buoyancy.state, buoyancy.gramsShortG, buoyancy.gramsOverG)}
    </p>
    <p class="muted">The float is checked against its rated capacity. Finish the shooting in the water.</p>
    {#if session.suggestion}
      {#each session.suggestion.flags as flag (flag.code + flag.message)}
        <p class="flag">{flag.message}</p>
      {/each}
      <p>{session.suggestion.note}</p>
    {/if}
  </section>

  <section class="card stack">
    <h2>Drawing</h2>
    <p class="muted">Side-on view. Positions are measured up from the hook. Drag a shot to move it.</p>
    <RigDiagram {rig} onMove={(shotId, positionMm) => onChange(moveShotOnRig(session, shotId, positionMm))} />
  </section>

  <section class="card stack">
    <h2>Presentation</h2>
    <p class="muted">Still water. The float cocks to the shot on this rig. Bite buttons are examples, and they do not change the rig.</p>
    <WaterAnimation {rig} />
  </section>

  <section class="card stack">
    <h2>Shot on the rig</h2>
    <ul class="shot-list">
      {#each [...rig.shot].sort((a, b) => b.positionMm - a.positionMm) as shot (shot.id)}
        <li class="shot-item stack">
          <strong>{shotLabel(shot.size, shot.olivetteMarkingG)}</strong>
          <p>{formatLength(shot.positionMm, rig.displayUnit)} from the hook · {shot.group} · {formatGrams(shot.weightG, 3)}</p>
          <div class="row">
            <button type="button" onclick={() => onChange(nudgeShot(session, shot.id, 1))}>Up {nudgeLabel(rig.displayUnit)}</button>
            <button type="button" onclick={() => onChange(nudgeShot(session, shot.id, -1))}>Down {nudgeLabel(rig.displayUnit)}</button>
            <button type="button" onclick={() => onChange(removeShotFromRig(session, shot.id))}>Remove</button>
          </div>
          {#if shot.group !== "olivette"}
            <label>
              Change size
              <select value={shot.size} onchange={(event) => onChange(resizeShot(session, shot.id, event.currentTarget.value as (typeof SHOT_SIZES)[number]))}>
                {#each SHOT_SIZES as size (size)}
                  <option value={size}>{size}</option>
                {/each}
              </select>
            </label>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  <section class="card stack">
    <h2>Adjust</h2>
    <label>
      Add a standard shot
      <select bind:value={addSize}>
        {#each SHOT_SIZES as size (size)}
          <option value={size}>{size}</option>
        {/each}
      </select>
    </label>
    {#if rig.displayUnit === "m"}
      <label>Place at, metres from the hook <input inputmode="decimal" bind:value={addMetres} /></label>
    {:else}
      <div class="row">
        <label>Feet from the hook <input inputmode="numeric" bind:value={addFeet} /></label>
        <label>Inches from the hook <input inputmode="decimal" bind:value={addInches} /></label>
      </div>
    {/if}
    <button type="button" onclick={() => onChange(addShotToRig(session, addSize, addPositionMm()))}>Add shot</button>

    {#if rig.displayUnit === "m"}
      <label>Hooklength, metres <input inputmode="decimal" bind:value={hookMetres} /></label>
    {:else}
      <div class="row">
        <label>Hooklength, feet <input inputmode="numeric" bind:value={hookFeet} /></label>
        <label>Hooklength, inches <input inputmode="decimal" bind:value={hookInches} /></label>
      </div>
    {/if}
    <button type="button" onclick={() => onChange(setHooklength(session, hooklengthMm()))}>Change hooklength</button>

    {#if rig.shot.some((item) => item.group === "olivette")}
      <label>
        Olivette grams
        <input inputmode="decimal" bind:value={olivetteText} />
      </label>
      <button type="button" onclick={() => onChange(setOlivetteGrams(session, Number(olivetteText)))}>Change olivette grams</button>
    {/if}

    <div class="row">
      <button type="button" disabled={session.undoStack.length === 0} onclick={() => onChange(undo(session))}>Undo</button>
      <button type="button" disabled={session.redoStack.length === 0} onclick={() => onChange(redo(session))}>Redo</button>
    </div>

    {#if session.confirmSuggestAgain}
      <p class="warn">Suggest again replaces the current shot. Continue?</p>
      <div class="row">
        <button class="primary" type="button" onclick={() => onChange(confirmSuggestAgain(session))}>Replace shot</button>
        <button type="button" onclick={() => onChange(cancelSuggestAgain(session))}>Keep edits</button>
      </div>
    {:else}
      <button type="button" onclick={() => onChange(requestSuggestAgain(session))}>Suggest again</button>
    {/if}
  </section>

  <section class="card stack">
    <h2>Save on this device</h2>
    {#if editingSaved}
      <p class="muted">Saving updates this named rig. Save as makes a second copy and leaves the original as it was last saved.</p>
    {/if}
    <label>
      Name
      <input bind:value={saveName} />
    </label>
    <button class="primary" type="button" onclick={save}>{editingSaved ? "Save changes" : "Save rig"}</button>
    {#if editingSaved}
      <label>
        Save as a new name
        <input bind:value={saveAsName} />
      </label>
      <button type="button" onclick={saveAs}>Save as a new rig</button>
    {/if}
    <div class="row">
      <button type="button" onclick={() => onChange(goToInputs(session))}>Edit inputs</button>
      <button type="button" onclick={() => onChange(goToStart(session))}>Start screen</button>
    </div>
  </section>
{:else}
  <p>No suggestion is open.</p>
{/if}
