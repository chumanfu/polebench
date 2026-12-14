<script lang="ts">
  import { bristleFill, stemStroke } from "../../graphics/float-profile";
  import type { FloatMetrics } from "../../graphics/rig-geometry";

  let {
    metrics,
    x,
    top,
    uid,
  }: {
    metrics: FloatMetrics;
    x: number;
    top: number;
    uid: string;
  } = $props();

  const bodyTop = $derived(metrics.bristleLength);
  const bodyBottom = $derived(metrics.bristleLength + metrics.bodyLength);
  const widestY = $derived(bodyTop + metrics.bodyLength * metrics.profile.widestAt);
  const half = $derived(metrics.bodyWidth / 2);

  const bodyPath = $derived.by(() => {
    const shoulder = half * 0.34;
    const tip = Math.max(1.1, half * 0.08);
    return [
      `M 0 ${bodyTop}`,
      `C ${shoulder} ${bodyTop + metrics.bodyLength * 0.06}, ${half} ${widestY - metrics.bodyLength * 0.16}, ${half} ${widestY}`,
      `C ${half} ${widestY + metrics.bodyLength * 0.2}, ${tip} ${bodyBottom - metrics.bodyLength * 0.1}, 0 ${bodyBottom}`,
      `C ${-tip} ${bodyBottom - metrics.bodyLength * 0.1}, ${-half} ${widestY + metrics.bodyLength * 0.2}, ${-half} ${widestY}`,
      `C ${-half} ${widestY - metrics.bodyLength * 0.16}, ${-shoulder} ${bodyTop + metrics.bodyLength * 0.06}, 0 ${bodyTop}`,
      "Z",
    ].join(" ");
  });

  const sight = $derived(Math.max(4, metrics.bristleLength * 0.12));
</script>

<g id="rig-float-{uid}" data-float-family={metrics.profile.family} transform="translate({x} {top})">
  <defs>
    <linearGradient id="body-{uid}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#3a4146" />
      <stop offset="0.28" stop-color="#1a1d1f" />
      <stop offset="0.72" stop-color="#0c0e10" />
      <stop offset="1" stop-color="#2a3034" />
    </linearGradient>
    <linearGradient id="bristle-{uid}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff6d8" stop-opacity="0.85" />
      <stop offset="0.45" stop-color={bristleFill(metrics.profile.bristleColour)} />
      <stop offset="1" stop-color="#c45e10" />
    </linearGradient>
  </defs>

  <rect
    x={-metrics.bristleWidth / 2}
    y="0"
    width={metrics.bristleWidth}
    height={metrics.bristleLength}
    rx={metrics.bristleWidth / 2}
    fill="url(#bristle-{uid})"
  />
  <rect
    x={-metrics.bristleWidth / 2}
    y="0"
    width={metrics.bristleWidth}
    height={sight}
    rx={metrics.bristleWidth / 2}
    fill="#1a120c"
  />
  <rect
    x={-metrics.bristleWidth / 2 + 0.4}
    y={sight * 0.35}
    width={Math.max(0.8, metrics.bristleWidth * 0.28)}
    height={sight * 0.7}
    rx="0.6"
    fill="#fff8e8"
    opacity="0.8"
  />

  <path d={bodyPath} fill="url(#body-{uid})" />
  <path
    d="M {-half * 0.35} {bodyTop + metrics.bodyLength * 0.16} C {-half * 0.55} {widestY}, {-half * 0.28} {bodyBottom - metrics.bodyLength * 0.2}, {-half * 0.12} {bodyBottom - 6}"
    fill="none"
    stroke="#d5dde2"
    stroke-width="1.1"
    opacity="0.35"
  />

  <ellipse cx={half * 0.72} cy={bodyBottom - 3} rx="2.4" ry="3.2" fill="none" stroke="#c5ced3" stroke-width="1.1" />

  <line
    x1="0"
    y1={bodyBottom - 1}
    x2="0"
    y2={bodyBottom + metrics.stemLength}
    stroke={stemStroke(metrics.profile.stemKind)}
    stroke-width={metrics.stemWidth}
    stroke-linecap="round"
  />
  {#each [0.18, 0.48, 0.78] as sleeve (sleeve)}
    <rect
      x={-Math.max(2.2, metrics.stemWidth * 1.15)}
      y={bodyBottom + metrics.stemLength * sleeve}
      width={Math.max(4.4, metrics.stemWidth * 2.3)}
      height={Math.max(3.2, metrics.stemWidth * 2.1)}
      rx="1.2"
      fill="#d7e4ea"
      opacity="0.72"
    />
  {/each}
</g>
