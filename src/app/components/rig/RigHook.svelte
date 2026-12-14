<script lang="ts">
  let {
    x,
    y,
    size,
    barbed,
  }: {
    x: number;
    y: number;
    size: number;
    barbed: boolean;
  } = $props();

  const scale = $derived(Math.min(1.7, Math.max(1.35, (26 - size) / 10)));
</script>

<g transform="translate({x} {y}) scale({scale})" aria-hidden="true">
  <circle cx="0" cy="0" r="2.6" fill="none" stroke="#f7f1e4" stroke-width="1.7" />
  <path
    d="M 0 2.6 L 0 16 C 0 27, 15 30, 16.5 19.5 C 17.2 14, 10.4 12.4, 9.2 17.6"
    fill="none"
    stroke="#f7f1e4"
    stroke-width="2.2"
    stroke-linecap="round"
  />
  {#if barbed}
    <path d="M 15.2 18.4 L 10.6 15.2" stroke="#f7f1e4" stroke-width="1.4" stroke-linecap="round" />
  {/if}
</g>
