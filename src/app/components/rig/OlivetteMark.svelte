<script lang="ts">
  let {
    x,
    y,
    shotId,
    label,
    draggable = false,
    selected = false,
    dragging = false,
    hitR = 22,
    onPointerDown,
    onKeyDown,
    rx = 5.2,
    ry = 13,
  }: {
    x: number;
    y: number;
    shotId: string;
    label: string;
    draggable?: boolean;
    selected?: boolean;
    dragging?: boolean;
    hitR?: number;
    onPointerDown?: (event: PointerEvent, shotId: string) => void;
    onKeyDown?: (event: KeyboardEvent, shotId: string) => void;
    rx?: number;
    ry?: number;
  } = $props();

  const radius = $derived(Math.max(hitR, Math.max(rx, ry) + 8));
</script>

{#snippet mark()}
  {#if selected}
    <ellipse class="shot-select" cx={x} cy={y} rx={rx + 5} ry={ry + 5} fill="none" stroke="#f4c14e" stroke-width="2.4" />
  {/if}
  <ellipse cx={x} cy={y} {rx} {ry} fill="#3e4a3c" />
  <ellipse cx={x} cy={y} rx={rx * 0.65} ry={ry * 0.81} fill="#5c6b56" />
  <ellipse cx={x - rx * 0.27} cy={y - ry * 0.23} rx={rx * 0.25} ry={ry * 0.32} fill="#d5e0cf" opacity="0.45" />
  <rect x={x - rx * 0.21} y={y - ry} width={rx * 0.42} height={ry * 2} rx="1" fill="#1c241c" opacity="0.35" />
{/snippet}

{#if draggable}
  <g
    class="olivette-mark"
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
  .olivette-mark {
    cursor: grab;
    touch-action: none;
    outline: none;
  }

  .olivette-mark.dragging {
    cursor: grabbing;
  }
</style>
