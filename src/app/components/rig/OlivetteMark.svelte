<script lang="ts">
  let {
    x,
    y,
    shotId,
    label,
    draggable = false,
    onPointer,
    rx = 5.2,
    ry = 13,
  }: {
    x: number;
    y: number;
    shotId: string;
    label: string;
    draggable?: boolean;
    onPointer?: (event: PointerEvent, shotId: string) => void;
    rx?: number;
    ry?: number;
  } = $props();
</script>

{#snippet mark()}
  <ellipse cx={x} cy={y} {rx} {ry} fill="#3e4a3c" />
  <ellipse cx={x} cy={y} rx={rx * 0.65} ry={ry * 0.81} fill="#5c6b56" />
  <ellipse cx={x - rx * 0.27} cy={y - ry * 0.23} rx={rx * 0.25} ry={ry * 0.32} fill="#d5e0cf" opacity="0.45" />
  <rect x={x - rx * 0.21} y={y - ry} width={rx * 0.42} height={ry * 2} rx="1" fill="#1c241c" opacity="0.35" />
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
