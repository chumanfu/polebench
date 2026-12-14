<script lang="ts">
  let {
    x,
    y,
    r,
    shotId,
    label,
    draggable = false,
    onPointer,
  }: {
    x: number;
    y: number;
    r: number;
    shotId: string;
    label: string;
    draggable?: boolean;
    onPointer?: (event: PointerEvent, shotId: string) => void;
  } = $props();
</script>

{#snippet mark()}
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
    role="button"
    tabindex="0"
    aria-label={label}
    onpointerdown={(event) => onPointer?.(event, shotId)}
  >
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
  }
</style>
