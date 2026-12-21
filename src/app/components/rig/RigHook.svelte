<script lang="ts">
  import { hookSizeScale, type HookProfile } from "../../graphics/hook-profile";

  let {
    x,
    y,
    size,
    barbed,
    profile,
    uid,
    drawScale = 1,
    angle = 0,
    halo = false,
  }: {
    x: number;
    y: number;
    size: number;
    barbed: boolean;
    profile: HookProfile;
    uid: string;
    /** Extra scale so the still drawing can match the hook's millimetre length. */
    drawScale?: number;
    /** Degrees. Over depth, −90 lays the shank along the bed. */
    angle?: number;
    /** Pale outline so a hook lying on the bed stays visible against the mud. */
    halo?: boolean;
  } = $props();

  const scale = $derived(hookSizeScale(size) * drawScale);
  const wire = $derived(
    Math.max(0.65, profile.wire * 0.82 * hookSizeScale(size) * Math.min(1.15, 0.55 + drawScale * 0.7)),
  );
  const shank = $derived(profile.shank * scale);
  const gape = $derived(profile.gape * scale);
  /** Round bend radius — close to a true U like the Guru photo. */
  const bendR = $derived(gape * 0.5);
  const finish = $derived(profile.finish === "grey" ? "#35322e" : "#875c30");
  const midTone = $derived(profile.finish === "grey" ? "#4f4a43" : "#9d6d38");
  const highlight = $derived(profile.finish === "grey" ? "#d2c9bb" : "#f0d4a0");

  const eyeX = $derived(profile.eye === "in" ? -1.8 * scale : profile.eye === "out" ? 1.8 * scale : 0);
  const eyeR = $derived(2.35 * scale);
  const eyeY = $derived(-eyeR * 1.05);
  /** Wire starts under the eye / at the spade root. */
  const shankTop = $derived(profile.end === "eye" ? eyeY + eyeR * 0.85 : 0.2 * scale);
  const knotY = $derived(profile.end === "eye" ? eyeY - eyeR * 1.55 : -6.8 * scale);

  const tipLean = $derived(
    profile.point === "straight" ? 0.05 : profile.point === "beaked" ? 0.11 : profile.point === "offset" ? 0.1 : 0.08,
  );

  const geometry = $derived.by(() => {
    const sweep = profile.shape === "swept" ? 2.2 * scale : 0;
    const bendY = shank;
    const rightX = gape;
    // Point climbs most of the shank height, then tips in — matches the photo.
    const tipY = shank * 0.18;
    const armJoinY = tipY + (bendY - tipY) * 0.22;
    const tipX = rightX * (1 - tipLean);
    return { sweep, bendY, rightX, tipX, tipY, armJoinY };
  });

  const wirePath = $derived.by(() => {
    const { sweep, bendY, rightX, tipX, tipY, armJoinY } = geometry;
    return [
      `M ${sweep * 0.08} ${shankTop}`,
      `C ${sweep} ${shank * 0.28}, ${sweep * 0.2} ${shank * 0.68}, 0 ${bendY}`,
      // sweep 0 = through the bottom in SVG y-down coords (a U, not an n).
      `A ${bendR} ${bendR} 0 0 0 ${rightX} ${bendY}`,
      `L ${rightX} ${armJoinY}`,
      `L ${tipX} ${tipY}`,
    ].join(" ");
  });

  const tipCap = $derived.by(() => {
    const { tipX, tipY, rightX, armJoinY } = geometry;
    const len = Math.max(wire * 1.4, 1.2 * scale);
    const dx = tipX - rightX;
    const dy = tipY - armJoinY;
    const hyp = Math.hypot(dx, dy) || 1;
    const px = -dy / hyp;
    const py = dx / hyp;
    const bx = tipX - (dx / hyp) * len;
    const by = tipY - (dy / hyp) * len;
    return `M ${tipX} ${tipY} L ${bx + px * len * 0.35} ${by + py * len * 0.35} L ${bx - px * len * 0.22} ${by - py * len * 0.22} Z`;
  });

  const barb = $derived.by(() => {
    const { tipX, tipY, rightX, armJoinY } = geometry;
    const t = 0.35;
    const bx = tipX + (rightX - tipX) * t;
    const by = tipY + (armJoinY - tipY) * t;
    const back = 1.9 * scale;
    return `M ${bx} ${by} L ${bx - back * 0.55} ${by + back * 0.45} L ${bx + back * 0.08} ${by + back * 0.15} Z`;
  });

  const stroke = $derived(Math.max(0.6, wire));
</script>

<g id="rig-hook-shape-{uid}" transform="translate({x} {y}) rotate({angle})" aria-hidden="true">
  {#if halo}
    <path
      d={wirePath}
      fill="none"
      stroke="#f6edd8"
      stroke-width={stroke * 2.3}
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  {/if}
  <path
    d={wirePath}
    fill="none"
    stroke={midTone}
    stroke-width={stroke * 1.14}
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d={wirePath}
    fill="none"
    stroke={finish}
    stroke-width={stroke}
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d={wirePath}
    fill="none"
    stroke={highlight}
    stroke-width={Math.max(0.25, stroke * 0.24)}
    stroke-linecap="round"
    stroke-linejoin="round"
    opacity="0.62"
    transform="translate({stroke * 0.12} {-stroke * 0.04})"
  />

  <path d={tipCap} fill={finish} />
  <path d={tipCap} fill={highlight} opacity="0.35" transform="translate({-0.1 * scale} {-0.06 * scale})" />

  {#if profile.end === "spade"}
    <!-- Flared spade, wider at the top, tapering into the shank. -->
    <path
      d="M {-1.7 * scale} {-5.8 * scale}
         C {-1.85 * scale} {-6.5 * scale}, {1.85 * scale} {-6.5 * scale}, {1.7 * scale} {-5.8 * scale}
         L {0.85 * scale} {-0.35 * scale}
         L {-0.85 * scale} {-0.35 * scale} Z"
      fill={finish}
    />
    <path
      d="M {-0.55 * scale} {-5.55 * scale} L {0.4 * scale} {-5.55 * scale}"
      stroke={highlight}
      stroke-width={Math.max(0.25, stroke * 0.16)}
      opacity="0.7"
      stroke-linecap="round"
    />
    <path
      d="M {-1.0 * scale} {-4.1 * scale} L {1.0 * scale} {-4.1 * scale}
         M {-0.9 * scale} {-2.95 * scale} L {0.9 * scale} {-2.95 * scale}
         M {-0.78 * scale} {-1.8 * scale} L {0.78 * scale} {-1.8 * scale}"
      fill="none"
      stroke="#163832"
      stroke-width={Math.max(0.4, 0.42 * scale)}
      stroke-linecap="round"
    />
  {:else}
    <circle
      cx={eyeX}
      cy={eyeY}
      r={eyeR}
      fill="none"
      stroke={finish}
      stroke-width={Math.max(stroke * 0.9, 1.15 * scale)}
    />
    <circle
      cx={eyeX - 0.2 * scale}
      cy={eyeY - 0.15 * scale}
      r={eyeR}
      fill="none"
      stroke={highlight}
      stroke-width={Math.max(0.25, stroke * 0.16)}
      opacity="0.48"
    />
    <path
      d="M {eyeX - 0.8 * scale} {shankTop + 0.9 * scale} L {eyeX + 0.8 * scale} {shankTop + 0.9 * scale}
         M {eyeX - 0.7 * scale} {shankTop + 2.0 * scale} L {eyeX + 0.7 * scale} {shankTop + 2.0 * scale}"
      fill="none"
      stroke="#163832"
      stroke-width={Math.max(0.4, 0.42 * scale)}
      stroke-linecap="round"
    />
  {/if}

  {#if barbed}
    <path d={barb} fill={finish} />
  {/if}

  <ellipse
    cx={profile.end === "eye" ? eyeX : 0}
    cy={knotY}
    rx={1.15 * scale}
    ry={0.85 * scale}
    fill="#12302a"
  />
  <path
    d="M {(profile.end === "eye" ? eyeX : 0) - 0.65 * scale} {knotY + 0.2 * scale}
       Q {profile.end === "eye" ? eyeX : 0} {knotY - 1.75 * scale}
       {(profile.end === "eye" ? eyeX : 0) + 0.75 * scale} {knotY - 0.1 * scale}"
    fill="none"
    stroke="#216054"
    stroke-width={Math.max(0.35, 0.45 * scale)}
    stroke-linecap="round"
  />
</g>
