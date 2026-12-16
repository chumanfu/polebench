<script lang="ts">
  import { RATING_GRAMS, resolveCapacity } from "../../engine/index";
  import { parseForm, type RigForm } from "../lib/form";
  import { formatLength } from "../lib/format";
  import {
    HOOK_SIZES,
    LIBRARY_FLOATS,
    LIBRARY_HOOK_PATTERNS,
    LIBRARY_HOOKLENGTH_LENGTHS,
    LIBRARY_HOOKLENGTHS,
    LIBRARY_MAINLINES,
    RATING_CHOICES,
  } from "../lib/library";

  let {
    form,
    onChange,
  }: {
    form: RigForm;
    onChange: (form: RigForm) => void;
  } = $props();

  let open = $state(true);
  const parsed = $derived(parseForm(form));
  const ratingPreview = $derived(resolveCapacity({ rating: form.ratingText }));

  function patch(partial: Partial<RigForm>) {
    onChange({ ...form, ...partial });
  }

  $effect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 640px)");
    const sync = () => {
      open = !mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  });
</script>

<section class="card stack result-inputs">
  <div class="result-inputs-head">
    <div>
      <p class="screen-kicker">Inputs</p>
      <h2>Rig inputs</h2>
    </div>
    <button type="button" class="ghost" aria-expanded={open} onclick={() => (open = !open)}>
      {open ? "Hide" : "Show"}
    </button>
  </div>
  {#if open}
    <p class="muted">Change these here. The drawing and cocked check update without leaving the result page.</p>

    <label>
      Float
      <select value={form.floatEntry} onchange={(event) => patch({ floatEntry: event.currentTarget.value as RigForm["floatEntry"] })}>
        <option value="library">Starter library</option>
        <option value="grams">Grams marked on the float</option>
        <option value="rating">4×-style rating</option>
      </select>
    </label>
    {#if form.floatEntry === "library"}
      <label>
        Library float
        <select value={form.floatId} onchange={(event) => patch({ floatId: event.currentTarget.value })}>
          {#each LIBRARY_FLOATS as item (item.id)}
            <option value={item.id}>{item.id} · {item.label} · {item.capacityG} g</option>
          {/each}
        </select>
      </label>
    {:else if form.floatEntry === "grams"}
      <label>
        Capacity, grams
        <input inputmode="decimal" value={form.capacityText} oninput={(event) => patch({ capacityText: event.currentTarget.value })} />
      </label>
    {:else}
      <label>
        Rating
        <select value={form.ratingText} onchange={(event) => patch({ ratingText: event.currentTarget.value, capacityText: "" })}>
          {#each RATING_CHOICES as rating (rating)}
            <option value={rating}>{rating} · {RATING_GRAMS[rating]} g</option>
          {/each}
          <option value="other">A rating that is not in the table</option>
        </select>
      </label>
      {#if form.ratingText === "other" || ratingPreview.status === "needs-grams"}
        <label>
          Grams from the float
          <input inputmode="decimal" value={form.capacityText} oninput={(event) => patch({ capacityText: event.currentTarget.value })} />
        </label>
      {/if}
    {/if}

    <label>
      Mainline
      <select value={form.mainlineEntry} onchange={(event) => patch({ mainlineEntry: event.currentTarget.value as RigForm["mainlineEntry"] })}>
        <option value="library">Starter library</option>
        <option value="manual">Typed diameter</option>
      </select>
    </label>
    {#if form.mainlineEntry === "library"}
      <label>
        Mainline diameter
        <select value={form.mainlineId} onchange={(event) => patch({ mainlineId: event.currentTarget.value })}>
          {#each LIBRARY_MAINLINES as item (item.id)}
            <option value={item.id}>{item.id} · {item.diameterMm} mm</option>
          {/each}
        </select>
      </label>
    {:else}
      <label>
        Mainline diameter, mm
        <input inputmode="decimal" value={form.mainlineDiameterText} oninput={(event) => patch({ mainlineDiameterText: event.currentTarget.value })} />
      </label>
    {/if}

    <label>
      Hooklength length
      <select value={form.hooklengthLengthEntry} onchange={(event) => patch({ hooklengthLengthEntry: event.currentTarget.value as RigForm["hooklengthLengthEntry"] })}>
        <option value="library">Starter lengths</option>
        <option value="manual">Typed length</option>
      </select>
    </label>
    {#if form.hooklengthLengthEntry === "library"}
      <label>
        Length
        <select value={form.hooklengthLengthId} onchange={(event) => patch({ hooklengthLengthId: event.currentTarget.value })}>
          {#each LIBRARY_HOOKLENGTH_LENGTHS as item (item.id)}
            <option value={item.id}>{item.label}</option>
          {/each}
        </select>
      </label>
    {:else if form.displayUnit === "m"}
      <label>
        Hooklength, metres
        <input inputmode="decimal" value={form.hooklengthMetres} oninput={(event) => patch({ hooklengthMetres: event.currentTarget.value })} />
      </label>
    {:else}
      <div class="row">
        <label>Feet <input inputmode="numeric" value={form.hooklengthFeet} oninput={(event) => patch({ hooklengthFeet: event.currentTarget.value })} /></label>
        <label>Inches <input inputmode="decimal" value={form.hooklengthInches} oninput={(event) => patch({ hooklengthInches: event.currentTarget.value })} /></label>
      </div>
    {/if}

    <label>
      Hooklength line
      <select value={form.hooklineEntry} onchange={(event) => patch({ hooklineEntry: event.currentTarget.value as RigForm["hooklineEntry"] })}>
        <option value="library">Starter library</option>
        <option value="manual">Typed diameter</option>
      </select>
    </label>
    {#if form.hooklineEntry === "library"}
      <label>
        Hooklength diameter
        <select value={form.hooklineId} onchange={(event) => patch({ hooklineId: event.currentTarget.value })}>
          {#each LIBRARY_HOOKLENGTHS as item (item.id)}
            <option value={item.id}>{item.id} · {item.diameterMm} mm</option>
          {/each}
        </select>
      </label>
    {:else}
      <label>
        Hooklength diameter, mm
        <input inputmode="decimal" value={form.hooklineDiameterText} oninput={(event) => patch({ hooklineDiameterText: event.currentTarget.value })} />
      </label>
    {/if}

    <label>
      Hook pattern
      <select value={form.hookEntry} onchange={(event) => patch({ hookEntry: event.currentTarget.value as RigForm["hookEntry"] })}>
        <option value="library">Generic pattern</option>
        <option value="manual">Typed pattern</option>
      </select>
    </label>
    {#if form.hookEntry === "library"}
      <label>
        Pattern
        <select value={form.hookPatternId} onchange={(event) => patch({ hookPatternId: event.currentTarget.value })}>
          {#each LIBRARY_HOOK_PATTERNS as item (item.id)}
            <option value={item.id}>{item.label}</option>
          {/each}
        </select>
      </label>
    {:else}
      <label>
        Pattern, optional
        <input value={form.hookPatternText} oninput={(event) => patch({ hookPatternText: event.currentTarget.value })} />
      </label>
    {/if}
    <div class="row">
      <label>
        UK size
        <select value={form.hookSizeText} onchange={(event) => patch({ hookSizeText: event.currentTarget.value })}>
          {#each HOOK_SIZES as size (size)}
            <option value={String(size)}>{size}</option>
          {/each}
        </select>
      </label>
      <label>
        Barb
        <select value={form.barb} onchange={(event) => patch({ barb: event.currentTarget.value as RigForm["barb"] })}>
          <option value="barbless">Barbless</option>
          <option value="barbed">Barbed</option>
          <option value="not-stated">Not stated</option>
        </select>
      </label>
    </div>

    {#if form.displayUnit === "m"}
      <label>
        Swim depth, metres
        <input inputmode="decimal" value={form.swimMetres} oninput={(event) => patch({ swimMetres: event.currentTarget.value })} />
      </label>
      <label>
        Main line depth, metres
        <input inputmode="decimal" value={form.depthMetres} oninput={(event) => patch({ depthMetres: event.currentTarget.value })} />
      </label>
    {:else}
      <div class="row">
        <label>Swim depth, feet <input inputmode="numeric" value={form.swimFeet} oninput={(event) => patch({ swimFeet: event.currentTarget.value })} /></label>
        <label>Swim depth, inches <input inputmode="decimal" value={form.swimInches} oninput={(event) => patch({ swimInches: event.currentTarget.value })} /></label>
      </div>
      <div class="row">
        <label>Main line depth, feet <input inputmode="numeric" value={form.depthFeet} oninput={(event) => patch({ depthFeet: event.currentTarget.value })} /></label>
        <label>Main line depth, inches <input inputmode="decimal" value={form.depthInches} oninput={(event) => patch({ depthInches: event.currentTarget.value })} /></label>
      </div>
    {/if}
    {#if parsed.depthMm !== null && parsed.mainlineDepthMm !== null}
      <p class="muted">
        Total fishing length: {formatLength(parsed.depthMm, form.displayUnit)}
      </p>
    {/if}

    <fieldset class="stack">
      <legend>Shotting pattern</legend>
      {#each [
        ["bulk-plus-droppers", "Bulk plus droppers"],
        ["bulk-only", "Bulk only"],
        ["strung", "Strung shot"],
        ["olivette", "Olivette"],
        ["locking-shot", "Locking shot"],
      ] as [id, label]}
        <label class="tap choice-option">
          <input type="radio" name="result-pattern" checked={form.pattern === id} onchange={() => patch({ pattern: id as RigForm["pattern"] })} />
          {label}
        </label>
      {/each}
    </fieldset>

    {#if form.pattern === "bulk-plus-droppers" || form.droppersBelowOlivette === "yes"}
      <label>
        Dropper count
        <input inputmode="numeric" value={form.dropperCountText} oninput={(event) => patch({ dropperCountText: event.currentTarget.value })} />
      </label>
    {/if}

    {#if parsed.needsOlivetteGrams}
      <label>
        Olivette grams, optional (0.2–12)
        <input inputmode="decimal" value={form.olivetteGramsText} oninput={(event) => patch({ olivetteGramsText: event.currentTarget.value })} />
      </label>
    {/if}

    {#if parsed.errors.length > 0}
      <ul class="error">
        {#each parsed.errors as issue (issue.field + issue.message)}
          <li>{issue.message}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .result-inputs-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .result-inputs-head h2,
  .result-inputs-head .screen-kicker {
    margin: 0;
  }

  .ghost {
    min-height: 44px;
  }
</style>
