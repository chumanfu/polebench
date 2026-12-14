<script lang="ts">
  import { checkBuoyancy, type Rig } from "../../engine/index";
  import { formatLength, shotLabel } from "../lib/format";
  import { buildScene, shotRadius, yForDepth } from "../graphics/rig-geometry";
  import OlivetteMark from "./rig/OlivetteMark.svelte";
  import PoleFloat from "./rig/PoleFloat.svelte";
  import { hookShape } from "../graphics/hook-profile";
  import RigHook from "./rig/RigHook.svelte";
  import SplitShot from "./rig/SplitShot.svelte";

  let {
    rig,
    onMove,
  }: {
    rig: Rig;
    onMove?: (shotId: string, positionMm: number) => void;
  } = $props();

  const uid = `g${Math.random().toString(36).slice(2, 9)}`;
  const scene = $derived(buildScene(rig, 360));
  const hookProfile = $derived(hookShape(rig.hook));
  const buoyancy = $derived(checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG));

  function positionFromY(y: number): number {
    const span = scene.hookY - scene.waterY;
    const t = (y - scene.waterY) / Math.max(span, 1);
    const fromHook = (1 - Math.min(1, Math.max(0, t))) * rig.depthMm;
    return Math.min(rig.depthMm, Math.max(1, fromHook));
  }

  function onPointer(event: PointerEvent, shotId: string) {
    if (!onMove) return;
    const node = event.currentTarget as SVGElement;
    const svg = node.ownerSVGElement;
    const rect = svg?.getBoundingClientRect();
    if (!rect || !svg) return;
    const y = ((event.clientY - rect.top) / rect.height) * scene.height;
    onMove(shotId, positionFromY(y));
  }

  function leader(anchorY: number, labelY: number, fromX: number, toX: number): string {
    const mid = fromX + 16;
    return `M ${fromX} ${anchorY} L ${mid} ${anchorY} L ${mid} ${labelY} L ${toX} ${labelY}`;
  }
</script>

<svg
  class="diagram"
  viewBox="0 0 {scene.width} {scene.height}"
  role="img"
  aria-label="Side-on rig drawing, {rig.float.capacityG} g float, depth {formatLength(rig.depthMm, rig.displayUnit)}"
  data-presentation={buoyancy.state}
>
  <defs>
    <linearGradient id="sky-{uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7f4ea" />
      <stop offset="1" stop-color="#d5e3ea" />
    </linearGradient>
    <linearGradient id="water-{uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8ec4cf" />
      <stop offset="0.45" stop-color="#3e7d8c" />
      <stop offset="1" stop-color="#1a4250" />
    </linearGradient>
    <linearGradient id="bed-{uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8a7354" />
      <stop offset="1" stop-color="#5c4a34" />
    </linearGradient>
  </defs>

  <g id="rig-backdrop-{uid}">
    <rect x="0" y="0" width={scene.width} height={scene.waterY} fill="url(#sky-{uid})" />
    <path
      d="M 0 {scene.waterY - 18} C 40 {scene.waterY - 34}, 90 {scene.waterY - 16}, 140 {scene.waterY - 26} C 190 {scene.waterY - 36}, 250 {scene.waterY - 14}, 360 {scene.waterY - 22} L 360 {scene.waterY} L 0 {scene.waterY} Z"
      fill="#c5d2b8"
      opacity="0.7"
    />
    <rect x="0" y={scene.waterY} width={scene.width} height={scene.bedY - scene.waterY} fill="url(#water-{uid})" />
    <path
      d="M 0 {scene.bedY} C 70 {scene.bedY - 8}, 150 {scene.bedY + 4}, 230 {scene.bedY - 3} C 290 {scene.bedY - 8}, 330 {scene.bedY + 2}, 360 {scene.bedY} L 360 {scene.height} L 0 {scene.height} Z"
      fill="url(#bed-{uid})"
    />
  </g>

  <g id="rig-depth-{uid}">
    <line x1="18" y1={scene.waterY} x2="18" y2={scene.hookY} stroke="#e7f4f7" stroke-width="1.2" opacity="0.85" />
    {#each scene.depthTicks as tick (tick.y)}
      <line x1="14" y1={tick.y} x2="24" y2={tick.y} stroke="#e7f4f7" stroke-width="1.2" />
    {/each}
    <text x="28" y={scene.waterY + 14} font-size="11" fill="#f4fbfc">0</text>
    <text x="28" y={scene.hookY - 4} font-size="11" fill="#f4fbfc">{formatLength(rig.depthMm, rig.displayUnit)}</text>
  </g>

  <PoleFloat metrics={scene.float} x={scene.lineX} top={scene.floatTop} {uid} />

  <g id="rig-waterline-{uid}">
    <rect
      x="0"
      y={scene.waterY}
      width={scene.width}
      height={scene.height - scene.waterY}
      fill="#1d5c6c"
      opacity="0.16"
    />
    <path
      d="M 0 {scene.waterY} C 50 {scene.waterY - 2}, 110 {scene.waterY + 2}, 180 {scene.waterY} C 250 {scene.waterY - 2}, 310 {scene.waterY + 2}, 360 {scene.waterY}"
      fill="none"
      stroke="#f4fbfc"
      stroke-width="1.6"
    />
    <ellipse
      cx={scene.lineX}
      cy={scene.waterY}
      rx={Math.max(5, scene.float.bristleWidth * 1.8)}
      ry="2.2"
      fill="none"
      stroke="#f7fdff"
      stroke-width="1"
      opacity="0.9"
    />
  </g>

  <g id="rig-line-{uid}">
    <line
      x1={scene.lineX}
      y1={scene.floatTop + scene.float.bristleLength + scene.float.bodyLength + scene.float.stemLength}
      x2={scene.lineX}
      y2={scene.joinY}
      stroke="#102027"
      stroke-width="1.7"
    />
    <ellipse cx={scene.lineX} cy={scene.joinY - 3} rx="3.2" ry="4.2" fill="none" stroke="#1c2a30" stroke-width="1.1" />
    <ellipse cx={scene.lineX} cy={scene.joinY + 3} rx="3.2" ry="4.2" fill="none" stroke="#245246" stroke-width="1.1" />
    <line
      x1={scene.lineX}
      y1={scene.joinY + 6}
      x2={scene.lineX}
      y2={scene.hookY - 16}
      stroke="#245246"
      stroke-width="1.05"
    />
    <rect x="28" y={scene.joinY - 22} width="118" height="16" rx="4" fill="#f7f4ec" opacity="0.92" />
    <text x="34" y={scene.joinY - 10} font-size="11" fill="#1a2428">
      Hooklength {formatLength(rig.hooklength.lengthMm, rig.displayUnit)}
    </text>
  </g>

  <g id="rig-shot-{uid}">
    {#each rig.shot as shot (shot.id)}
      {@const y = yForDepth(shot.positionMm, rig.depthMm, scene.waterY, scene.hookY)}
      {#if shot.group === "olivette"}
        <OlivetteMark
          x={scene.lineX}
          {y}
          shotId={shot.id}
          label={shotLabel(shot.size, shot.olivetteMarkingG)}
          draggable={Boolean(onMove)}
          onPointer={onPointer}
        />
      {:else}
        <SplitShot
          x={scene.lineX}
          {y}
          r={shotRadius(shot.weightG, false)}
          shotId={shot.id}
          label={shotLabel(shot.size, shot.olivetteMarkingG)}
          draggable={Boolean(onMove)}
          onPointer={onPointer}
        />
      {/if}
    {/each}
  </g>

  <g id="rig-hook-{uid}">
    <RigHook
      x={scene.lineX}
      y={scene.hookY}
      size={rig.hook.size}
      barbed={rig.hook.barb === "barbed"}
      profile={hookProfile}
      {uid}
    />
    <text x={scene.lineX + 34} y={scene.hookY + 18} font-size="12" fill="#f7f1e4">Hook {rig.hook.size}</text>
  </g>

  <g id="rig-labels-{uid}">
    {#each scene.labels as label (label.id)}
      <path
        d={leader(label.anchorY, label.labelY, scene.lineX + 8, scene.lineX + 28)}
        fill="none"
        stroke="#f4efe4"
        stroke-width="1"
        opacity="0.9"
      />
      <rect
        x={scene.lineX + 28}
        y={label.labelY - label.height / 2}
        width="148"
        height={label.height}
        rx="5"
        fill="#f7f4ec"
        stroke="#d5cbb8"
      />
      <text x={scene.lineX + 34} y={label.labelY + 4} font-size="11" fill="#1a2428">{label.text}</text>
    {/each}
  </g>
</svg>
