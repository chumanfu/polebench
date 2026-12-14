<script lang="ts">
  let {
    x,
    y,
    r,
    shotId,
    label,
    draggable = false,
    selected = false,
    dragging = false,
    hitR = 22,
    onPointerDown,
    onKeyDown,
  }: {
    x: number;
    y: number;
    r: number;
    shotId: string;
    label: string;
    draggable?: boolean;
    selected?: boolean;
    dragging?: boolean;
    hitR?: number;
    onPointerDown?: (event: PointerEvent, shotId: string) => void;
    onKeyDown?: (event: KeyboardEvent, shotId: string) => void;
  } = $props();

  const radius = $derived(Math.max(hitR, r + 8));
</script>

{#snippet mark()}
  {#if selected}
    <circle class="shot-select" cx={x} cy={y} r={r + 4.5} fill="none" stroke="#f4c14e" stroke-width="2.4" />
  {/if}
  <circle cx={x} cy={y} r={r} fill="#3a434a" stroke="#12171a" stroke-width="0.8" />
  <circle cx={x - r * 0.28} cy={y - r * 0.3} r={r * 0.32} fill="#e7eef2" opacity="0.7" />
  <path
    d="M {x - r * 0.22} {y - r * 0.98} L {x} {y + r * 0.05} L {x + r * 0.22} {y - r * 0.98} Z"
    fill="#101416"
  />
  <path
    d="M {x - r * 0.72} {y + r * 0.15} Q {x} {y + r * 0.05} {x + r * 0.72} {y + r * 0.15}"
    fill="none"
    stroke="#0d1113"
    stroke-width="0.8"
  />
{/snippet}

{#if draggable}
  <g
    class="split-shot"
    class:selected
    class:dragging
    role="button"
    tabindex="0"
    aria-label={label}
    aria-pressed={selected}
    data-shot-id={shotId}
    onpointerdown={(event) => onPointerDown?.(event, shotId)}
    onkeydown={(event) => onKeyDown?.(event, shotId)}
  >
    <circle class="shot-hit" cx={x} cy={y} r={radius} fill="transparent" />
    {@render mark()}
  </g>
{:else}
  <g aria-hidden="true">
    {@render mark()}
  </g>
{/if}

<style>
  .split-shot {
    cursor: grab;
    touch-action: none;
    outline: none;
  }

  .split-shot.dragging {
    cursor: grabbing;
  }

  .split-shot:focus-visible .shot-select,
  .split-shot:focus-visible .shot-hit {
    stroke: #f7fdff;
    stroke-width: 2;
  }
</style>
