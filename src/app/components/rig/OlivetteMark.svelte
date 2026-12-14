<script lang="ts">
  let {
    x,
    y,
    shotId,
    label,
    draggable = false,
    onPointer,
  }: {
    x: number;
    y: number;
    shotId: string;
    label: string;
    draggable?: boolean;
    onPointer?: (event: PointerEvent, shotId: string) => void;
  } = $props();
</script>

{#snippet mark()}
  <ellipse cx={x} cy={y} rx="5.2" ry="13" fill="#3e4a3c" />
  <ellipse cx={x} cy={y} rx="3.4" ry="10.5" fill="#5c6b56" />
  <ellipse cx={x - 1.4} cy={y - 3} rx="1.3" ry="4.2" fill="#d5e0cf" opacity="0.45" />
  <rect x={x - 1.1} y={y - 13} width="2.2" height="26" rx="1" fill="#1c241c" opacity="0.35" />
{/snippet}

{#if draggable}
  <g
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
