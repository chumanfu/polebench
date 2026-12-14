<script lang="ts">
  import { NUDGE_MM, SNAP_INCH_MM, checkBuoyancy, constrainShotPosition, type Rig } from "../../engine/index";
  import { formatLength, shotLabel } from "../lib/format";
  import {
    buildScene,
    lineStrokePx,
    olivetteRadiiPx,
    positionFromY,
    positionY,
    shotRadiusPx,
  } from "../graphics/rig-geometry";
  import { REMOVE_SIZE_PX, removeButtonBox } from "../graphics/remove-button";
  import OlivetteMark from "./rig/OlivetteMark.svelte";
  import PoleFloat from "./rig/PoleFloat.svelte";
  import { hookShape } from "../graphics/hook-profile";
  import RigHook from "./rig/RigHook.svelte";
  import SplitShot from "./rig/SplitShot.svelte";

  let {
    rig,
    onMove,
    onRemove,
  }: {
    rig: Rig;
    onMove?: (shotId: string, positionMm: number) => void;
    onRemove?: (shotId: string) => void;
  } = $props();

  const uid = `g${Math.random().toString(36).slice(2, 9)}`;
  const editable = $derived(Boolean(onMove));
  let selectedId = $state<string | null>(null);
  let draggingId = $state<string | null>(null);
  let previewMm = $state<number | null>(null);
  let host = $state<HTMLDivElement | null>(null);
  let hitR = $state(22);
  let removeBox = $state<{ left: number; top: number } | null>(null);

  const displayShot = $derived.by(() => {
    if (!draggingId || previewMm === null) return rig.shot;
    return rig.shot.map((item) => (item.id === draggingId ? { ...item, positionMm: previewMm! } : item));
  });
  const paintShot = $derived.by(() => {
    if (!selectedId) return displayShot;
    return [
      ...displayShot.filter((item) => item.id !== selectedId),
      ...displayShot.filter((item) => item.id === selectedId),
    ];
  });
  const displayRig = $derived({ ...rig, shot: displayShot });
  const scene = $derived(buildScene(draggingId ? rig : displayRig, 360));
  const hookProfile = $derived(hookShape(rig.hook));
  const buoyancy = $derived(checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG));
  const stemTipY = $derived(scene.floatTop + scene.float.totalLength);
  const selectedShot = $derived(displayShot.find((item) => item.id === selectedId) ?? null);
  const liveMm = $derived(previewMm ?? selectedShot?.positionMm ?? null);

  function measureHit() {
    const svg = host?.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width <= 0) {
      hitR = 22;
      return;
    }
    hitR = Math.max(22 * (scene.width / rect.width), 16);
  }

  function placeRemove() {
    if (!host || !selectedShot || !editable) {
      removeBox = null;
      return;
    }
    const svg = host.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    if (!svg || !rect || rect.width <= 0) {
      removeBox = null;
      return;
    }
    const label = scene.labels.find((item) => item.shotIds?.includes(selectedShot.id));
    const group = label ? svg.querySelector(`[data-label-id="${label.id}"]`) : null;
    const pill = group?.querySelector("rect")?.getBoundingClientRect();
    const text = group?.querySelector("text")?.getBoundingClientRect();
    const fallbackY = positionY(scene, rig.depthMm, selectedShot.positionMm);
    const fallbackRight = rect.left + ((scene.lineX + 28 + 148) / scene.width) * rect.width;
    const labelRight = Math.max(pill?.right ?? fallbackRight, text?.right ?? fallbackRight);
    const labelCenterY = pill ? (pill.top + pill.bottom) / 2 : rect.top + (fallbackY / scene.height) * rect.height;
    const placed = removeButtonBox({
      labelRight: labelRight - hostRect.left,
      labelCenterY: labelCenterY - hostRect.top,
      minLeft: 0,
      maxRight: window.innerWidth - hostRect.left - 4,
      minTop: -REMOVE_SIZE_PX / 2,
      maxBottom: hostRect.height + REMOVE_SIZE_PX / 2,
    });
    removeBox = placed;
  }

  $effect(() => {
    selectedId;
    previewMm;
    rig.shot;
    scene.height;
    scene.labels;
    measureHit();
    placeRemove();
  });

  function svgY(event: PointerEvent): number | null {
    const svg = host?.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return null;
    return ((event.clientY - rect.top) / rect.height) * scene.height;
  }

  function shotUnderPointer(event: PointerEvent): string | null {
    const svg = host?.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const x = ((event.clientX - rect.left) / rect.width) * scene.width;
    const y = ((event.clientY - rect.top) / rect.height) * scene.height;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const shot of displayShot) {
      const dist = Math.hypot(x - scene.lineX, y - shotY(shot.positionMm));
      if (dist > hitR + 1) continue;
      if (dist < bestDist - 1) {
        bestId = shot.id;
        bestDist = dist;
        continue;
      }
      if (Math.abs(dist - bestDist) <= 1 && (shot.id === selectedId || bestId !== selectedId)) {
        bestId = shot.id;
        bestDist = Math.min(bestDist, dist);
      }
    }
    return bestId;
  }

  function onShotPointerDown(event: PointerEvent, shotId: string) {
    if (!onMove) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    shotId = shotUnderPointer(event) ?? shotId;
    selectedId = shotId;
    draggingId = shotId;
    const y = svgY(event);
    if (y !== null) {
      previewMm = constrainShotPosition(rig, shotId, positionFromY(scene, rig.depthMm, y), rig.displayUnit);
    } else {
      previewMm = rig.shot.find((item) => item.id === shotId)?.positionMm ?? null;
    }
    const node = event.currentTarget as Element;
    node.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!draggingId || !onMove) return;
    event.preventDefault();
    const y = svgY(event);
    if (y === null) return;
    previewMm = constrainShotPosition(rig, draggingId, positionFromY(scene, rig.depthMm, y), rig.displayUnit);
  }

  function finishDrag(event: PointerEvent) {
    if (!draggingId) return;
    const shotId = draggingId;
    const next = previewMm;
    draggingId = null;
    const start = rig.shot.find((item) => item.id === shotId)?.positionMm;
    previewMm = null;
    const node = event.target as Element | null;
    if (node && "hasPointerCapture" in node && node.hasPointerCapture?.(event.pointerId)) {
      node.releasePointerCapture(event.pointerId);
    }
    if (next !== null && start !== undefined && Math.abs(next - start) >= 0.05) {
      onMove?.(shotId, next);
    }
  }

  $effect(() => {
    if (!draggingId) return;
    const move = (event: PointerEvent) => onPointerMove(event);
    const up = (event: PointerEvent) => finishDrag(event);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  });

  function onShotKey(event: KeyboardEvent, shotId: string) {
    if (!onMove && !onRemove) return;
    selectedId = shotId;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const current = rig.shot.find((item) => item.id === shotId);
      if (!current || !onMove) return;
      const direction = event.key === "ArrowUp" ? 1 : -1;
      const step = rig.displayUnit === "ft-in" ? SNAP_INCH_MM : NUDGE_MM;
      onMove(shotId, constrainShotPosition(rig, shotId, current.positionMm + direction * step, rig.displayUnit));
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && onRemove) {
      event.preventDefault();
      onRemove(shotId);
      selectedId = null;
    }
    if (event.key === "Escape") selectedId = null;
  }

  function leader(anchorY: number, labelY: number, fromX: number, toX: number): string {
    const mid = fromX + 16;
    return `M ${fromX} ${anchorY} L ${mid} ${anchorY} L ${mid} ${labelY} L ${toX} ${labelY}`;
  }

  function breakMark(y: number): string {
    const x = scene.lineX;
    return `M ${x - 9} ${y - 4} L ${x + 9} ${y + 3} M ${x - 9} ${y + 2} L ${x + 9} ${y + 9}`;
  }

  function shotY(positionMm: number): number {
    return positionY(scene, rig.depthMm, positionMm);
  }
</script>

<svelte:window onresize={() => { measureHit(); placeRemove(); }} />

  <div class="diagram-edit" bind:this={host}>
  <svg
    class="diagram"
    class:editable
    viewBox="0 0 {scene.width} {scene.height}"
    role={editable ? "group" : "img"}
    aria-label="Side-on rig drawing, {rig.float.capacityG} g float, depth {formatLength(rig.depthMm, rig.displayUnit)}"
    data-presentation={buoyancy.state}
    data-scale={scene.pxPerMm.toFixed(4)}
    data-break={scene.lineBreak ? "yes" : "no"}
    data-selected={selectedId ?? ""}
    data-dragging={draggingId ? "yes" : "no"}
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
      {#if scene.lineBreak}
        <line
          x1={scene.lineX}
          y1={stemTipY}
          x2={scene.lineX}
          y2={scene.lineBreak.yTop}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
        <path d={breakMark(scene.lineBreak.yTop)} fill="none" stroke="#f7f4ec" stroke-width="1.6" stroke-linecap="round" />
        <path d={breakMark(scene.lineBreak.yBottom - 6)} fill="none" stroke="#f7f4ec" stroke-width="1.6" stroke-linecap="round" />
        <text x={scene.lineX + 18} y={(scene.lineBreak.yTop + scene.lineBreak.yBottom) / 2 + 4} font-size="12" fill="#f4fbfc">
          {formatLength(scene.lineBreak.omittedMm, rig.displayUnit)} not drawn
        </text>
        <line
          x1={scene.lineX}
          y1={scene.lineBreak.yBottom}
          x2={scene.lineX}
          y2={scene.joinY}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
      {:else}
        <line
          x1={scene.lineX}
          y1={stemTipY}
          x2={scene.lineX}
          y2={scene.joinY}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
      {/if}
      <ellipse cx={scene.lineX} cy={scene.joinY - 3} rx="3.2" ry="4.2" fill="none" stroke="#1c2a30" stroke-width="1.1" />
      <ellipse cx={scene.lineX} cy={scene.joinY + 3} rx="3.2" ry="4.2" fill="none" stroke="#245246" stroke-width="1.1" />
      <line
        x1={scene.lineX}
        y1={scene.joinY + 6}
        x2={scene.lineX}
        y2={scene.hookY - 8}
        stroke="#245246"
        stroke-width={lineStrokePx(rig.hooklength.line.diameterMm, scene.pxPerMm)}
      />
      <rect x="28" y={scene.joinY - 22} width="118" height="16" rx="4" fill="#f7f4ec" opacity="0.92" />
      <text x="34" y={scene.joinY - 10} font-size="11" fill="#1a2428">
        Hooklength {formatLength(rig.hooklength.lengthMm, rig.displayUnit)}
      </text>
    </g>

    <g id="rig-shot-{uid}">
      {#each paintShot as shot (shot.id)}
        {@const y = shotY(shot.positionMm)}
        {#if shot.group === "olivette"}
          {@const radii = olivetteRadiiPx(shot.olivetteMarkingG ?? shot.weightG, scene.pxPerMm)}
          <OlivetteMark
            x={scene.lineX}
            {y}
            rx={radii.rx}
            ry={radii.ry}
            shotId={shot.id}
            label="{shotLabel(shot.size, shot.olivetteMarkingG)}, {formatLength(shot.positionMm, rig.displayUnit)} from the hook"
            draggable={editable}
            selected={selectedId === shot.id}
            dragging={draggingId === shot.id}
            {hitR}
            onPointerDown={onShotPointerDown}
            onKeyDown={onShotKey}
          />
        {:else}
          <SplitShot
            x={scene.lineX}
            {y}
            r={shotRadiusPx(shot, scene.pxPerMm)}
            shotId={shot.id}
            label="{shotLabel(shot.size, shot.olivetteMarkingG)}, {formatLength(shot.positionMm, rig.displayUnit)} from the hook"
            draggable={editable}
            selected={selectedId === shot.id}
            dragging={draggingId === shot.id}
            {hitR}
            onPointerDown={onShotPointerDown}
            onKeyDown={onShotKey}
          />
        {/if}
      {/each}
    </g>

    {#if draggingId && liveMm !== null}
      {@const y = shotY(liveMm)}
      <g id="rig-live-distance-{uid}" aria-hidden="true">
        <rect x={scene.lineX + 28} y={y - 28} width="78" height="18" rx="4" fill="#102027" opacity="0.92" />
        <text x={scene.lineX + 32} y={y - 15} font-size="11" fill="#f7f1e4">{formatLength(liveMm, rig.displayUnit)}</text>
      </g>
    {/if}

    <g id="rig-hook-{uid}">
      <RigHook
        x={scene.lineX}
        y={scene.hookY}
        size={rig.hook.size}
        barbed={rig.hook.barb === "barbed"}
        profile={hookProfile}
        drawScale={scene.hookScale}
        {uid}
      />
      <text x={scene.lineX + 28} y={scene.hookY + 16} font-size="12" fill="#f7f1e4">Hook {rig.hook.size}</text>
    </g>

    <g id="rig-labels-{uid}">
      {#each scene.labels as label (label.id)}
        <g data-label-id={label.id}>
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
        </g>
      {/each}
    </g>
  </svg>

  {#if editable && selectedShot && removeBox && !draggingId}
    <button
      type="button"
      class="shot-remove"
      style="left: {removeBox.left}px; top: {removeBox.top}px;"
      aria-label="Remove {shotLabel(selectedShot.size, selectedShot.olivetteMarkingG)}"
      onpointerdown={(event) => event.stopPropagation()}
      onclick={() => {
        const id = selectedShot?.id;
        selectedId = null;
        if (id) onRemove?.(id);
      }}
    >
      <span aria-hidden="true">×</span>
    </button>
  {/if}

  {#if editable && selectedShot && !draggingId}
    <p class="diagram-live" aria-live="polite">
      Selected {shotLabel(selectedShot.size, selectedShot.olivetteMarkingG)}, {formatLength(selectedShot.positionMm, rig.displayUnit)} from the hook. Arrow keys move it. Delete removes it.
    </p>
  {:else if editable && draggingId && liveMm !== null}
    <p class="diagram-live" aria-live="polite">{formatLength(liveMm, rig.displayUnit)} from the hook</p>
  {/if}
</div>

<style>
  .diagram-edit {
    position: relative;
    overflow: visible;
  }

  .diagram.editable {
    touch-action: pan-y;
  }

  .shot-remove {
    position: absolute;
    z-index: 2;
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border-radius: 999px;
    border: 2px solid #7a1f1f;
    background: #fff6f4;
    color: #7a1f1f;
    font-size: 1.5rem;
    line-height: 1;
    display: grid;
    place-items: center;
    touch-action: manipulation;
  }

  .diagram-live {
    margin: 0.45rem 0 0;
    font-size: 0.95rem;
  }
</style>
