<script lang="ts">
  import type { Rig } from "../../engine/index";
  import { formatLength, shotLabel } from "../lib/format";

  let {
    rig,
    onMove,
  }: {
    rig: Rig;
    onMove?: (shotId: string, positionMm: number) => void;
  } = $props();

  const width = 320;
  const height = 520;
  const top = 36;
  const bottom = 470;
  const lineX = 160;

  function yFor(positionMm: number): number {
    const depth = Math.max(rig.depthMm, 1);
    const t = 1 - positionMm / depth;
    return top + t * (bottom - top);
  }

  function positionFromY(y: number): number {
    const depth = Math.max(rig.depthMm, 1);
    const t = (y - top) / (bottom - top);
    const fromHook = (1 - Math.min(1, Math.max(0, t))) * depth;
    return Math.min(depth, Math.max(1, fromHook));
  }

  function onPointer(event: PointerEvent, shotId: string) {
    if (!onMove) return;
    const svg = event.currentTarget as SVGElement;
    const rect = svg.ownerSVGElement?.getBoundingClientRect();
    if (!rect) return;
    const y = ((event.clientY - rect.top) / rect.height) * height;
    onMove(shotId, positionFromY(y));
  }
</script>

<svg class="diagram" viewBox="0 0 {width} {height}" role="img" aria-label="Side-on rig drawing">
  <line x1="24" y1={top} x2={width - 24} y2={top} stroke="#1d4e5a" stroke-width="2" />
  <text x="28" y="24" font-size="14" fill="#102027">Water surface · depth {formatLength(rig.depthMm, rig.displayUnit)}</text>
  <ellipse cx={lineX} cy={top + 18} rx="16" ry="28" fill="#c4302a" />
  <line x1={lineX} y1={top + 46} x2={lineX} y2={bottom} stroke="#20343a" stroke-width="2" />
  {#each rig.shot as shot (shot.id)}
    <g>
      <circle
        cx={lineX}
        cy={yFor(shot.positionMm)}
        r={shot.group === "olivette" ? 11 : 7}
        fill={shot.group === "olivette" ? "#3d4a3a" : "#1b1f22"}
        role="button"
        tabindex="0"
        aria-label={shotLabel(shot.size, shot.olivetteMarkingG)}
        onpointerdown={(event) => onPointer(event, shot.id)}
      />
      <text x={lineX + 18} y={yFor(shot.positionMm) + 4} font-size="13" fill="#102027">
        {shotLabel(shot.size, shot.olivetteMarkingG)} · {formatLength(shot.positionMm, rig.displayUnit)}
      </text>
    </g>
  {/each}
  <line
    x1={lineX - 18}
    y1={yFor(rig.hooklength.lengthMm)}
    x2={lineX + 18}
    y2={yFor(rig.hooklength.lengthMm)}
    stroke="#0b5f4d"
    stroke-width="3"
  />
  <text x="28" y={Math.min(bottom - 8, yFor(rig.hooklength.lengthMm) - 6)} font-size="13" fill="#0b5f4d">
    Hooklength {formatLength(rig.hooklength.lengthMm, rig.displayUnit)}
  </text>
  <path d="M {lineX} {bottom} q 10 16 0 28 q -14 -6 -8 -20" fill="none" stroke="#20343a" stroke-width="2" />
  <text x={lineX + 16} y={bottom + 18} font-size="13" fill="#102027">Hook {rig.hook.size}</text>
</svg>
