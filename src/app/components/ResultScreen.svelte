<script lang="ts">
  import { COCKED_TOLERANCE_G, SHOT_SIZES, budgetFor, feetInchesToMm, metresToMm } from "../../engine/index";
  import { formatGrams, formatLength, formatState, nudgeLabel, patternLabel, shotLabel } from "../lib/format";
  import { saveAsNamedRig, saveNamedRig } from "../lib/persist";
  import { encodeShareLink } from "../lib/share-codec";
  import { renderShareImage, shareImageFileName, shareOrDownloadImage } from "../lib/share-image";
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
    resetSuggestedPlacement,
    resizeShot,
    setHooklength,
    setOlivetteGrams,
    undo,
    type BuilderSession,
  } from "../lib/session";
  import { loadResultView, saveResultView, type ResultView } from "../lib/result-view";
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
  let includeNotes = $state(false);
  let shareMessage = $state<string | null>(null);
  let shareUrl = $state<string | null>(null);
  let shareTooLong = $state(false);
  let drawingHost = $state<HTMLDivElement | null>(null);
  let resultView = $state<ResultView>(loadResultView());
  let undoToast = $state(false);
  let toastTimer = 0;
  const remainderG = $derived(
    rig && buoyancy ? Math.max(0, budgetFor(rig.float.capacityG, rig.allowanceG) - buoyancy.shotTotalG) : 0,
  );
  const edited = $derived(Boolean(rig?.manualOverride || rig?.pattern === "edited"));
  const cockWarning = $derived(Boolean(edited && buoyancy && buoyancy.state !== "cocked"));

  function showView(view: ResultView) {
    resultView = view;
    saveResultView(view);
  }

  function onViewKey(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next: ResultView = event.key === "ArrowLeft" || event.key === "Home" ? "drawing" : "animation";
    showView(next);
    const id = next === "drawing" ? "rig-view-drawing" : "rig-view-animation";
    document.getElementById(id)?.focus();
  }

  $effect(() => {
    if (!rig) return;
    const nextName = rig.name ?? session.form.name;
    saveName = nextName;
    if (!saveAsName) saveAsName = nextName ? `${nextName} copy` : "";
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
      change(markSaved(session, record.id, record.name));
      await onSaved();
    } catch {
      change({ ...session, message: "The rig was not saved." });
    }
  }

  function diagramSvg(): SVGSVGElement | null {
    return drawingHost?.querySelector("svg.diagram") ?? null;
  }

  function clearUndoToast() {
    undoToast = false;
    window.clearTimeout(toastTimer);
  }

  function change(next: typeof session) {
    clearUndoToast();
    onChange(next);
  }

  function showUndoToast() {
    undoToast = true;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      undoToast = false;
    }, 6000);
  }

  function removeFromDrawing(shotId: string) {
    const before = session.rig?.shot.length ?? 0;
    const next = removeShotFromRig(session, shotId);
    change(next);
    if (next.rig && next.rig.shot.length !== before) showUndoToast();
  }

  function undoFromToast() {
    change(undo(session));
  }

  function rigForShare(): typeof rig {
    if (!rig) return null;
    if (includeNotes) return rig;
    const { notes: _notes, ...rest } = rig;
    return rest;
  }

  async function shareImage() {
    const source = rigForShare();
    if (!source) return;
    try {
      const blob = await renderShareImage(source, diagramSvg());
      const result = await shareOrDownloadImage(blob, shareImageFileName(source), source.name ?? "Untitled rig");
      shareMessage = result === "shared" ? "Share sheet opened for the image." : "Share image downloaded.";
    } catch {
      shareMessage = "The share image could not be created.";
    }
  }

  async function createShareLink() {
    if (!rig) return;
    shareTooLong = false;
    shareUrl = null;
    try {
      const encoded = await encodeShareLink(rig, {
        includeNotes,
        origin: window.location.origin,
        pathname: window.location.pathname,
      });
      if (!encoded.ok) {
        shareTooLong = true;
        shareMessage = encoded.message;
        return;
      }
      shareUrl = encoded.url;
      try {
        await navigator.clipboard.writeText(encoded.url);
        shareMessage = "Share link copied. The rig is in the link, not on a server.";
      } catch {
        shareMessage = "Share link ready. Copy it from the box below.";
      }
    } catch {
      shareMessage = "The share link could not be created.";
    }
  }

  async function shareLinkNative() {
    if (!shareUrl) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: rig?.name ?? "Untitled rig", url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      shareMessage = "Share link copied.";
    } catch {
      shareMessage = "Copy the share link from the box below.";
    }
  }

  async function saveAs() {
    if (!rig) return;
    try {
      const record = await saveAsNamedRig(session, saveAsName || saveName);
      change({
        ...markSaved(session, record.id, record.name),
        message: "Saved as a new rig on this device. The earlier save is unchanged.",
      });
      saveAsName = `${record.name} copy`;
      await onSaved();
    } catch {
      change({ ...session, message: "The rig was not saved." });
    }
  }
</script>

{#if rig && buoyancy}
  <section class="card stack">
    <p class="screen-kicker">Result</p>
    <h2>{rig.name || "Suggestion"}</h2>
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
        <dt>Shot budget</dt>
        <dd>{formatGrams(budgetFor(rig.float.capacityG, rig.allowanceG), 3)}</dd>
      </div>
      <div>
        <dt>Shot total</dt>
        <dd>{formatGrams(buoyancy.shotTotalG, 3)}</dd>
      </div>
      <div>
        <dt>Remainder</dt>
        <dd>{formatGrams(remainderG, 3)}</dd>
      </div>
      <div>
        <dt>Load</dt>
        <dd>{formatGrams(buoyancy.loadG, 3)}</dd>
      </div>
      <div>
        <dt>Difference</dt>
        <dd>{formatGrams(buoyancy.differenceG, 3)}</dd>
      </div>
      <div>
        <dt>Allowance</dt>
        <dd>{formatGrams(rig.allowanceG, 3)}</dd>
      </div>
    </dl>
    <p class={buoyancy.state === "cocked" ? "ok" : "warn"}>
      {formatState(buoyancy.state, buoyancy.gramsShortG, buoyancy.gramsOverG)}
      {#if Math.abs(buoyancy.differenceG) <= COCKED_TOLERANCE_G && rig.shot.length > 0}
        · within ±{formatGrams(COCKED_TOLERANCE_G, 2)}
      {:else}
        · outside ±{formatGrams(COCKED_TOLERANCE_G, 2)}
      {/if}
    </p>
    {#if cockWarning}
      <p class="warn" role="status">This edited rig no longer cocks within the ±{formatGrams(COCKED_TOLERANCE_G, 2)} tolerance. The drawing and animation show the current tip.</p>
    {/if}
    {#if edited}
      <p class="muted">Shot positions are your override of the engine placement.</p>
      <button type="button" onclick={() => change(resetSuggestedPlacement(session))}>Reset to suggested placement</button>
    {/if}
    <p class="muted">The float is checked against its rated capacity. Finish the shooting in the water.</p>
    {#if session.suggestion}
      {#each session.suggestion.flags as flag (flag.code + flag.message)}
        <p class="flag">{flag.message}</p>
      {/each}
      <p>{session.suggestion.note}</p>
    {/if}
  </section>

  <section class="card stack">
    <h2>Rig view</h2>
    <div class="segmented" role="tablist" aria-label="Rig view" tabindex="-1" onkeydown={onViewKey}>
      <button
        type="button"
        role="tab"
        id="rig-view-drawing"
        aria-controls="rig-view-panel"
        aria-selected={resultView === "drawing"}
        tabindex={resultView === "drawing" ? 0 : -1}
        onclick={() => showView("drawing")}
      >Drawing</button>
      <button
        type="button"
        role="tab"
        id="rig-view-animation"
        aria-controls="rig-view-panel"
        aria-selected={resultView === "animation"}
        tabindex={resultView === "animation" ? 0 : -1}
        onclick={() => showView("animation")}
      >Animation</button>
    </div>
    <div id="rig-view-panel" role="tabpanel" aria-labelledby={resultView === "drawing" ? "rig-view-drawing" : "rig-view-animation"}>
      {#if resultView === "drawing"}
        <p class="muted">Side-on view. Positions are measured up from the hook. Select a shot, then drag it along the line or tap × to remove it.</p>
        <div bind:this={drawingHost}>
          <RigDiagram
            {rig}
            onMove={(shotId, positionMm) => change(moveShotOnRig(session, shotId, positionMm))}
            onRemove={removeFromDrawing}
          />
        </div>
      {:else}
        <p class="muted">Still water. The float cocks to the shot on this rig. Bite buttons are examples, and they do not change the rig.</p>
        <WaterAnimation {rig} />
      {/if}
    </div>
    {#if resultView === "animation"}
      <div class="share-drawing" aria-hidden="true" bind:this={drawingHost}>
        <RigDiagram {rig} />
      </div>
    {/if}
  </section>

  <section class="card stack">
    <h2>Shot on the rig</h2>
    <ul class="shot-list">
      {#each [...rig.shot].sort((a, b) => b.positionMm - a.positionMm) as shot (shot.id)}
        <li class="shot-item stack">
          <strong>{shotLabel(shot.size, shot.olivetteMarkingG)}</strong>
          <p>{formatLength(shot.positionMm, rig.displayUnit)} from the hook · {shot.group} · {formatGrams(shot.weightG, 3)}</p>
          <div class="row">
            <button type="button" onclick={() => change(nudgeShot(session, shot.id, 1))}>Up {nudgeLabel(rig.displayUnit)}</button>
            <button type="button" onclick={() => change(nudgeShot(session, shot.id, -1))}>Down {nudgeLabel(rig.displayUnit)}</button>
            <button type="button" onclick={() => removeFromDrawing(shot.id)}>Remove</button>
          </div>
          {#if shot.group !== "olivette"}
            <label>
              Change size
              <select value={shot.size} onchange={(event) => change(resizeShot(session, shot.id, event.currentTarget.value as (typeof SHOT_SIZES)[number]))}>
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
    <button type="button" onclick={() => change(addShotToRig(session, addSize, addPositionMm()))}>Add shot</button>

    {#if rig.displayUnit === "m"}
      <label>Hooklength, metres <input inputmode="decimal" bind:value={hookMetres} /></label>
    {:else}
      <div class="row">
        <label>Hooklength, feet <input inputmode="numeric" bind:value={hookFeet} /></label>
        <label>Hooklength, inches <input inputmode="decimal" bind:value={hookInches} /></label>
      </div>
    {/if}
    <button type="button" onclick={() => change(setHooklength(session, hooklengthMm()))}>Change hooklength</button>

    {#if rig.shot.some((item) => item.group === "olivette")}
      <label>
        Olivette grams
        <input inputmode="decimal" bind:value={olivetteText} />
      </label>
      <button type="button" onclick={() => change(setOlivetteGrams(session, Number(olivetteText)))}>Change olivette grams</button>
    {/if}

    <div class="row">
      <button type="button" disabled={session.undoStack.length === 0} onclick={() => change(undo(session))}>Undo</button>
      <button type="button" disabled={session.redoStack.length === 0} onclick={() => change(redo(session))}>Redo</button>
    </div>

    {#if session.confirmSuggestAgain}
      <p class="warn">Suggest again replaces the current shot. Continue?</p>
      <div class="row">
        <button class="primary" type="button" onclick={() => change(confirmSuggestAgain(session))}>Replace shot</button>
        <button type="button" onclick={() => change(cancelSuggestAgain(session))}>Keep edits</button>
      </div>
    {:else}
      <button type="button" onclick={() => change(requestSuggestAgain(session))}>Suggest again</button>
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
      <button type="button" onclick={() => change(goToInputs(session))}>Edit inputs</button>
      <button type="button" onclick={() => change(goToStart(session))}>Home</button>
    </div>
  </section>

  <section class="card stack">
    <h2>Share</h2>
    <p class="muted">Share a still image, or a read-only link. The link keeps the rig in the address hash, so it is not sent to the server. No account is needed to view it.</p>
    {#if rig.notes?.bait || rig.notes?.venue}
      <label class="tap">
        <input type="checkbox" bind:checked={includeNotes} />
        Include bait and venue notes
      </label>
      <p class="muted">Notes stay off unless you turn this on.</p>
    {/if}
    {#if shareMessage}
      <p class={shareTooLong || shareMessage.includes("could not") ? "error" : "ok"}>{shareMessage}</p>
    {/if}
    <button class="primary" type="button" onclick={shareImage}>Share image</button>
    <button type="button" onclick={createShareLink}>Create share link</button>
    {#if shareTooLong}
      <p class="warn">The image is the fallback when a link would pass 1,800 characters.</p>
      <button type="button" onclick={shareImage}>Share as an image instead</button>
    {/if}
    {#if shareUrl}
      <label>
        Share link
        <textarea readonly rows="3">{shareUrl}</textarea>
      </label>
      <button type="button" onclick={shareLinkNative}>Share or copy link</button>
    {/if}
  </section>
  {#if undoToast}
    <div class="undo-toast" role="status">
      <p>Shot removed.</p>
      <button type="button" onclick={undoFromToast}>Undo</button>
    </div>
  {/if}
{:else}
  <p>No suggestion is open.</p>
{/if}
