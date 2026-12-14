<script lang="ts">
  import { hookSizeScale, hookWire, type HookProfile } from "../../graphics/hook-profile";

  let {
    x,
    y,
    size,
    barbed,
    profile,
    uid,
    drawScale = 1,
  }: {
    x: number;
    y: number;
    size: number;
    barbed: boolean;
    profile: HookProfile;
    uid: string;
    /** Extra scale so the still drawing can match the hook's millimetre length. */
    drawScale?: number;
  } = $props();

  const scale = $derived(hookSizeScale(size) * drawScale);
  const wire = $derived(hookWire(profile, size));
  const shank = $derived(profile.shank * scale);
  const gape = $derived(profile.gape * scale);
  const bend = $derived(profile.bend * scale);
  const finish = $derived(profile.finish === "grey" ? "#4a463f" : "#8d6840");
  const highlight = $derived(profile.finish === "grey" ? "#b7b1a6" : "#e0b56a");

  const eyeX = $derived(profile.eye === "in" ? -2.4 * scale : profile.eye === "out" ? 2.4 * scale : 0);
  const eyeY = $derived(-4.4 * scale);
  const shankTop = $derived(profile.end === "eye" ? 0.4 * scale : -1.1 * scale);
  const knotY = $derived(profile.end === "eye" ? eyeY - 4.6 * scale : -8.8 * scale);

  type Point = { x: number; y: number };

  function cubic(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  }

  const tip = $derived.by(() => {
    const lean =
      profile.point === "straight"
        ? 0.06
        : profile.point === "beaked"
          ? 0.12
          : profile.point === "offset"
            ? 0.1
            : 0.16;
    return { x: gape - gape * lean, y: shank * 0.34 };
  });

  const centerline = $derived.by(() => {
    const sweep = profile.shape === "swept" ? 3.2 * scale : 0;
    const start = { x: sweep * 0.15, y: shankTop };
    const shankEnd = { x: 0, y: shank };
    const points: Point[] = [];
    for (let i = 0; i <= 6; i += 1) {
      const t = i / 6;
      points.push(cubic(start, { x: sweep, y: shank * 0.34 }, { x: sweep * 0.35, y: shank * 0.74 }, shankEnd, t));
    }
    const rx = gape / 2;
    for (let i = 1; i <= 16; i += 1) {
      const angle = Math.PI - (Math.PI * i) / 16;
      points.push({
        x: rx + rx * Math.cos(angle),
        y: shank + bend * Math.sin(angle),
      });
    }
    const riseStart = points[points.length - 1] ?? { x: gape, y: shank };
    const straightEnd = { x: gape, y: tip.y + (shank - tip.y) * 0.22 };
    for (let i = 1; i <= 8; i += 1) {
      const t = i / 8;
      points.push({
        x: riseStart.x + (straightEnd.x - riseStart.x) * t,
        y: riseStart.y + (straightEnd.y - riseStart.y) * t,
      });
    }
    for (let i = 1; i <= 4; i += 1) {
      const t = i / 4;
      points.push({
        x: straightEnd.x + (tip.x - straightEnd.x) * t,
        y: straightEnd.y + (tip.y - straightEnd.y) * t,
      });
    }
    return points;
  });

  function outline(points: Point[], thickness: number): string {
    if (points.length < 2) return "";
    const left: Point[] = [];
    const right: Point[] = [];
    const last = points.length - 1;
    for (let i = 0; i < points.length; i += 1) {
      const prev = points[Math.max(0, i - 1)] ?? points[0]!;
      const next = points[Math.min(last, i + 1)] ?? points[last]!;
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const along = i / last;
      const taper = along > 0.92 ? Math.max(0.12, (1 - along) / 0.08) : 1;
      const half = (thickness * taper) / 2;
      const point = points[i]!;
      left.push({ x: point.x + nx * half, y: point.y + ny * half });
      right.push({ x: point.x - nx * half, y: point.y - ny * half });
    }
    const tipPoint = points[last]!;
    const ring = [...left, tipPoint, ...right.reverse()];
    return ring.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ") + " Z";
  }

  const body = $derived(outline(centerline, wire));
  const edge = $derived(outline(centerline, Math.max(0.45, wire * 0.34)));

  const barb = $derived.by(() => {
    const back = 2.4 * scale;
    const along = centerline[Math.max(0, centerline.length - 3)] ?? tip;
    return `M ${along.x} ${along.y} L ${along.x - back * 0.45} ${along.y + back * 0.7} L ${along.x + back * 0.1} ${along.y + back * 0.25} Z`;
  });
</script>

<g id="rig-hook-shape-{uid}" transform="translate({x} {y})" aria-hidden="true">
  <path d={body} fill={finish} />
  <path d={edge} fill={highlight} opacity="0.38" transform="translate({-wire * 0.16} {-wire * 0.04})" />

  {#if profile.end === "spade"}
    <path
      d="M {-1.35 * scale} {-7.4 * scale}
         L {1.35 * scale} {-7.4 * scale}
         L {1.05 * scale} {-5.6 * scale}
         L {0.72 * scale} {-1.5 * scale}
         L {-0.72 * scale} {-1.5 * scale}
         L {-1.05 * scale} {-5.6 * scale} Z"
      fill={finish}
    />
    <path
      d="M {-0.55 * scale} {-6.8 * scale} L {0.15 * scale} {-6.8 * scale}"
      stroke={highlight}
      stroke-width={Math.max(0.35, wire * 0.18)}
      opacity="0.75"
    />
  {:else}
    <circle cx={eyeX} cy={eyeY} r={2.7 * scale} fill="none" stroke={finish} stroke-width={Math.max(wire, 1.5 * scale)} />
    <circle
      cx={eyeX - 0.3 * scale}
      cy={eyeY - 0.25 * scale}
      r={2.7 * scale}
      fill="none"
      stroke={highlight}
      stroke-width={Math.max(0.35, wire * 0.22)}
      opacity="0.45"
    />
  {/if}

  {#if barbed}
    <path d={barb} fill={finish} />
  {/if}

  {#if profile.end === "spade"}
    <path
      d="M {-0.95 * scale} {-5.1 * scale} L {0.95 * scale} {-5.1 * scale}
         M {-0.8 * scale} {-3.8 * scale} L {0.8 * scale} {-3.8 * scale}
         M {-0.7 * scale} {-2.5 * scale} L {0.7 * scale} {-2.5 * scale}"
      fill="none"
      stroke="#24584c"
      stroke-width={Math.max(0.4, 0.42 * scale)}
      stroke-linecap="round"
    />
  {:else}
    <path
      d="M {eyeX - 0.85 * scale} {0.8 * scale} L {eyeX + 0.85 * scale} {0.8 * scale}
         M {eyeX - 0.75 * scale} {2.1 * scale} L {eyeX + 0.75 * scale} {2.1 * scale}"
      fill="none"
      stroke="#24584c"
      stroke-width={Math.max(0.4, 0.42 * scale)}
      stroke-linecap="round"
    />
  {/if}
  <ellipse
    cx={profile.end === "eye" ? eyeX : 0}
    cy={knotY}
    rx={1.45 * scale}
    ry={1.05 * scale}
    fill="#1d4a40"
  />
  <path
    d="M {(profile.end === "eye" ? eyeX : 0) - 0.8 * scale} {knotY + 0.3 * scale}
       Q {profile.end === "eye" ? eyeX : 0} {knotY - 2.4 * scale}
       {(profile.end === "eye" ? eyeX : 0) + 0.9 * scale} {knotY - 0.2 * scale}"
    fill="none"
    stroke="#2f6a58"
    stroke-width={Math.max(0.45, 0.55 * scale)}
    stroke-linecap="round"
  />
</g>
