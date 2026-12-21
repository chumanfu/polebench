<script lang="ts">
  import {
    NUDGE_MM,
    OLIVETTE_MAX_G,
    OLIVETTE_MIN_G,
    SHOT_SIZES,
    SNAP_INCH_MM,
    checkBuoyancy,
    constrainShotPosition,
    proposeNewShotPosition,
    type HookInput,
    type Rig,
    type ShotSize,
  } from "../../engine/index";
  import { formatLength, shotLabel } from "../lib/format";
  import { placePopupBox } from "../graphics/popup-anchor";
  import {
    OMITTED_LINE_MESSAGE,
    OVERDEPTH_HOOK_ANGLE,
    buildScene,
    drawnShotCeilingMm,
    isHiddenByBreak,
    lineStrokePx,
    linePoint,
    olivetteRadiiPx,
    positionFromPoint,
    positionY,
    shotRadiusPx,
  } from "../graphics/rig-geometry";
  import { HOOK_SIZES, LIBRARY_HOOK_PATTERNS, findHookPattern } from "../lib/library";
  import OlivetteMark from "./rig/OlivetteMark.svelte";
  import PoleFloat from "./rig/PoleFloat.svelte";
  import { hookShape } from "../graphics/hook-profile";
  import RigHook from "./rig/RigHook.svelte";
  import SplitShot from "./rig/SplitShot.svelte";

  let {
    rig,
    onMove,
    onRemove,
    onAdd,
    onResize,
    onChangeHook,
    onOlivetteGrams,
  }: {
    rig: Rig;
    onMove?: (shotId: string, positionMm: number) => void;
    onRemove?: (shotId: string) => void;
    onAdd?: (size: ShotSize, positionMm: number, count: number) => void;
    onResize?: (shotId: string, size: ShotSize) => void;
    onChangeHook?: (hook: HookInput) => void;
    onOlivetteGrams?: (grams: number) => void;
  } = $props();

  type Popup =
    | { kind: "add"; positionMm: number; left: number; top: number; message: string | null }
    | { kind: "edit"; shotId: string; left: number; top: number }
    | { kind: "hook"; left: number; top: number };

  const uid = `g${Math.random().toString(36).slice(2, 9)}`;
  const editable = $derived(Boolean(onMove));
  let selectedId = $state<string | null>(null);
  let hookSelected = $state(false);
  let draggingId = $state<string | null>(null);
  let previewMm = $state<number | null>(null);
  let host = $state<HTMLDivElement | null>(null);
  let popupEl = $state<HTMLDivElement | null>(null);
  let hitR = $state(22);
  let popup = $state<Popup | null>(null);
  let dragOrigin = $state<{ x: number; y: number; shotId: string } | null>(null);
  let addSize = $state<ShotSize>("No. 10");
  let addCount = $state("1");
  let editSize = $state<ShotSize>("No. 10");
  let olivetteText = $state("");
  let hookEntry = $state<"library" | "manual">("library");
  let hookPatternId = $state(LIBRARY_HOOK_PATTERNS[0]?.id ?? "light-wide-gape");
  let hookPatternText = $state("");
  let hookSizeText = $state("16");
  let hookBarb = $state<HookInput["barb"]>("barbless");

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
  // Freeze the break on the pre-drag rig so the gap cannot jump under the pointer.
  const scene = $derived(buildScene(draggingId ? rig : displayRig, 360));
  const placementLimits = $derived.by(() => {
    const maxMm = drawnShotCeilingMm(scene, rig.depthMm);
    return maxMm < rig.depthMm - 1e-6 ? { maxMm } : {};
  });
  const hookProfile = $derived(hookShape(rig.hook));
  const buoyancy = $derived(checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG));
  const stemTipY = $derived(scene.floatTop + scene.float.totalLength);
  const selectedShot = $derived(displayShot.find((item) => item.id === selectedId) ?? null);
  const liveMm = $derived(previewMm ?? selectedShot?.positionMm ?? null);
  const editShot = $derived.by(() => {
    const current = popup;
    if (!current || current.kind !== "edit") return null;
    return rig.shot.find((item) => item.id === current.shotId) ?? null;
  });

  function measureHit() {
    const svg = host?.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width <= 0) {
      hitR = 22;
      return;
    }
    hitR = Math.max(22 * (scene.width / rect.width), 16);
  }

  function hostPoint(clientX: number, clientY: number): { left: number; top: number } | null {
    if (!host) return null;
    const hostRect = host.getBoundingClientRect();
    return { left: clientX - hostRect.left, top: clientY - hostRect.top };
  }

  function anchoredPopup(anchor: { left: number; top: number }, width = 240, height = 220): { left: number; top: number } {
    if (!host) return anchor;
    const hostRect = host.getBoundingClientRect();
    return placePopupBox({
      anchorLeft: anchor.left + 12,
      anchorTop: anchor.top + 12,
      width,
      height,
      hostWidth: Math.min(hostRect.width, window.innerWidth - hostRect.left - 4),
      hostHeight: Math.max(hostRect.height, 320),
    });
  }

  function closePopup() {
    popup = null;
  }

  function openEdit(shotId: string, clientX: number, clientY: number) {
    const shot = rig.shot.find((item) => item.id === shotId);
    if (!shot) return;
    selectedId = shotId;
    hookSelected = false;
    if (shot.group === "olivette") {
      olivetteText = String(shot.olivetteMarkingG ?? shot.weightG);
    } else if (shot.size) {
      editSize = shot.size;
    }
    const point = hostPoint(clientX, clientY) ?? { left: 40, top: 40 };
    const box = anchoredPopup(point, 240, 210);
    popup = { kind: "edit", shotId, left: box.left, top: box.top };
  }

  function openAdd(positionMm: number, clientX: number, clientY: number, message: string | null) {
    selectedId = null;
    hookSelected = false;
    const point = hostPoint(clientX, clientY) ?? { left: 40, top: 40 };
    const box = anchoredPopup(point, 240, 230);
    popup = { kind: "add", positionMm, left: box.left, top: box.top, message };
  }

  function openHook(clientX: number, clientY: number) {
    selectedId = null;
    hookSelected = true;
    hookEntry = rig.hook.source === "manual" ? "manual" : "library";
    hookPatternId = rig.hook.libraryId ?? LIBRARY_HOOK_PATTERNS[0]?.id ?? "light-wide-gape";
    hookPatternText = rig.hook.pattern ?? "";
    hookSizeText = String(rig.hook.size);
    hookBarb = rig.hook.barb;
    const point = hostPoint(clientX, clientY) ?? { left: 40, top: 40 };
    const box = anchoredPopup(point, 250, 260);
    popup = { kind: "hook", left: box.left, top: box.top };
  }

  $effect(() => {
    selectedId;
    hookSelected;
    previewMm;
    rig.shot;
    scene.height;
    measureHit();
  });

  $effect(() => {
    if (!popup) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePopup();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!popupEl) return;
      if (popupEl.contains(event.target as Node)) return;
      closePopup();
    };
    window.addEventListener("keydown", onKey);
    // Attach on the next tick so the opening pointerdown does not dismiss immediately.
    const timer = window.setTimeout(() => {
      window.addEventListener("pointerdown", onPointer);
    }, 0);
    queueMicrotask(() => {
      popupEl?.querySelector<HTMLElement>("button, select, input")?.focus();
    });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  });

  function svgPoint(event: PointerEvent): { x: number; y: number } | null {
    const svg = host?.querySelector("svg.diagram");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * scene.width,
      y: ((event.clientY - rect.top) / rect.height) * scene.height,
    };
  }

  function svgY(event: PointerEvent): number | null {
    return svgPoint(event)?.y ?? null;
  }

  function shotUnderPointer(event: PointerEvent): string | null {
    const point = svgPoint(event);
    if (!point) return null;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const shot of displayShot) {
      const at = linePoint(scene, rig.depthMm, shot.positionMm);
      const dist = Math.hypot(point.x - at.x, point.y - at.y);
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

  function nearHook(event: PointerEvent): boolean {
    const point = svgPoint(event);
    if (!point) return false;
    const reach = Math.max(hitR + 4, 28);
    if (scene.overDepthMm > 0) {
      return (
        point.x >= scene.hookX - reach &&
        point.x <= scene.hookX + Math.max(reach, scene.hookScale * 40) &&
        Math.abs(point.y - scene.bedY) <= reach
      );
    }
    return Math.hypot(point.x - scene.hookX, point.y - scene.hookY) <= reach;
  }

  function nearLine(event: PointerEvent): boolean {
    const point = svgPoint(event);
    if (!point) return false;
    const onHang =
      Math.abs(point.x - scene.lineX) <= Math.max(hitR, 18) &&
      point.y >= stemTipY - 4 &&
      point.y <= scene.bedY + 4;
    const onLay =
      scene.overDepthMm > 0 &&
      point.x >= scene.lineX - 4 &&
      point.x <= scene.hookX + 8 &&
      Math.abs(point.y - scene.bedY) <= Math.max(hitR, 18);
    return onHang || onLay;
  }

  function onShotPointerDown(event: PointerEvent, shotId: string) {
    if (!onMove) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    closePopup();
    shotId = shotUnderPointer(event) ?? shotId;
    selectedId = shotId;
    hookSelected = false;
    dragOrigin = { x: event.clientX, y: event.clientY, shotId };
    draggingId = null;
    previewMm = rig.shot.find((item) => item.id === shotId)?.positionMm ?? null;
    const node = event.currentTarget as Element;
    node.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!dragOrigin || !onMove) return;
    const dx = event.clientX - dragOrigin.x;
    const dy = event.clientY - dragOrigin.y;
    if (!draggingId) {
      if (Math.hypot(dx, dy) < 5) return;
      draggingId = dragOrigin.shotId;
      closePopup();
    }
    event.preventDefault();
    const point = svgPoint(event);
    if (!point) return;
    previewMm = constrainShotPosition(
      rig,
      draggingId,
      positionFromPoint(scene, rig.depthMm, point.x, point.y),
      rig.displayUnit,
      placementLimits,
    );
  }

  function finishDrag(event: PointerEvent) {
    if (!dragOrigin) return;
    const shotId = dragOrigin.shotId;
    const moved = Boolean(draggingId);
    const next = previewMm;
    const start = rig.shot.find((item) => item.id === shotId)?.positionMm;
    draggingId = null;
    dragOrigin = null;
    previewMm = null;
    const node = event.target as Element | null;
    if (node && "hasPointerCapture" in node && node.hasPointerCapture?.(event.pointerId)) {
      node.releasePointerCapture(event.pointerId);
    }
    if (moved && next !== null && start !== undefined && Math.abs(next - start) >= 0.05) {
      onMove?.(shotId, next);
      return;
    }
    openEdit(shotId, event.clientX, event.clientY);
  }

  $effect(() => {
    if (!dragOrigin) return;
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
    hookSelected = false;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const rect = (event.currentTarget as Element).getBoundingClientRect();
      openEdit(shotId, rect.left + rect.width / 2, rect.top + rect.height / 2);
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const current = rig.shot.find((item) => item.id === shotId);
      if (!current || !onMove) return;
      const direction = event.key === "ArrowUp" ? 1 : -1;
      const step = rig.displayUnit === "ft-in" ? SNAP_INCH_MM : NUDGE_MM;
      onMove(
        shotId,
        constrainShotPosition(
          rig,
          shotId,
          current.positionMm + direction * step,
          rig.displayUnit,
          placementLimits,
        ),
      );
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && onRemove) {
      event.preventDefault();
      onRemove(shotId);
      selectedId = null;
      hookSelected = false;
      closePopup();
    }
    if (event.key === "Escape") {
      selectedId = null;
      hookSelected = false;
      closePopup();
    }
  }

  function onDiagramPointerDown(event: PointerEvent) {
    if (!editable || !onAdd) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    // Shot and hook handlers stop propagation, so a bubbled event is empty canvas/line.
    if (nearHook(event)) {
      event.preventDefault();
      event.stopPropagation();
      openHook(event.clientX, event.clientY);
      return;
    }
    if (!nearLine(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const point = svgPoint(event);
    if (!point) return;
    const raw = positionFromPoint(scene, rig.depthMm, point.x, point.y);
    if (isHiddenByBreak(scene, raw)) {
      openAdd(raw, event.clientX, event.clientY, OMITTED_LINE_MESSAGE);
      return;
    }
    const proposal = proposeNewShotPosition(rig, raw, rig.displayUnit, placementLimits);
    if (!proposal.ok) {
      openAdd(raw, event.clientX, event.clientY, proposal.message);
      return;
    }
    openAdd(proposal.positionMm, event.clientX, event.clientY, null);
  }

  function submitAdd() {
    if (popup?.kind !== "add" || !onAdd) return;
    if (popup.message) return;
    onAdd(addSize, popup.positionMm, Number(addCount) || 1);
    closePopup();
  }

  function submitEditSize() {
    if (!editShot || !onResize || editShot.group === "olivette") return;
    onResize(editShot.id, editSize);
  }

  function submitOlivette() {
    if (!editShot || !onOlivetteGrams) return;
    const grams = Number(olivetteText);
    if (!(grams >= OLIVETTE_MIN_G && grams <= OLIVETTE_MAX_G)) return;
    onOlivetteGrams(grams);
  }

  function submitHook() {
    if (!onChangeHook) return;
    const size = Number(hookSizeText);
    if (!(size > 0)) return;
    if (hookEntry === "library") {
      const pattern = findHookPattern(hookPatternId);
      onChangeHook({
        source: "library",
        libraryId: hookPatternId,
        pattern: pattern?.label ?? hookPatternId,
        size,
        barb: hookBarb,
      });
    } else {
      onChangeHook({
        source: "manual",
        ...(hookPatternText ? { pattern: hookPatternText } : {}),
        size,
        barb: hookBarb,
      });
    }
    closePopup();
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

  function shotAt(positionMm: number): { x: number; y: number } {
    return linePoint(scene, rig.depthMm, positionMm);
  }
</script>

<svelte:window onresize={() => measureHit()} />

<div class="diagram-edit" bind:this={host}>
  <svg
    class="diagram"
    class:editable
    viewBox="0 0 {scene.width} {scene.height}"
    role={editable ? "group" : "img"}
    aria-label="Side-on rig drawing, {rig.float.capacityG} g float, swim {formatLength(rig.swimDepthMm, rig.displayUnit)}, fishing {formatLength(rig.depthMm, rig.displayUnit)}"
    data-presentation={buoyancy.state}
    data-scale={scene.pxPerMm.toFixed(4)}
    data-break={scene.lineBreak ? "yes" : "no"}
    data-selected={selectedId ?? (hookSelected ? "hook" : "")}
    data-hook-selected={hookSelected ? "yes" : "no"}
    data-dragging={draggingId ? "yes" : "no"}
    data-popup={popup?.kind ?? ""}
    onpointerdown={onDiagramPointerDown}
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
      <line x1="18" y1={scene.waterY} x2="18" y2={scene.overDepthMm > 0 ? scene.bedY : scene.hookY} stroke="#e7f4f7" stroke-width="1.2" opacity="0.85" />
      {#each scene.depthTicks as tick (tick.y)}
        <line x1="14" y1={tick.y} x2="24" y2={tick.y} stroke="#e7f4f7" stroke-width="1.2" />
      {/each}
      <text x="28" y={scene.waterY + 14} font-size="11" fill="#f4fbfc">0</text>
      {#if scene.overDepthMm > 0}
        <text x="28" y={scene.bedY - 20} font-size="11" fill="#f4fbfc">{formatLength(rig.depthMm, rig.displayUnit)}</text>
      {:else}
        <text x="28" y={scene.hookY - 4} font-size="11" fill="#f4fbfc">{formatLength(rig.depthMm, rig.displayUnit)}</text>
      {/if}
      {#if Math.abs(rig.swimDepthMm - rig.depthMm) > 1}
        <text
          x="28"
          y={scene.bedY - 6}
          font-size="11"
          fill="#f4fbfc"
        >{formatLength(rig.swimDepthMm, rig.displayUnit)}</text>
      {/if}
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
        <line
          x1={scene.lineX}
          y1={scene.lineBreak.yBottom}
          x2={scene.lineX}
          y2={Math.min(scene.joinY, scene.overDepthMm > 0 ? scene.bedY : scene.joinY)}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
      {:else}
        <line
          x1={scene.lineX}
          y1={stemTipY}
          x2={scene.lineX}
          y2={scene.overDepthMm > 0 ? Math.min(scene.joinY, scene.bedY) : scene.joinY}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
      {/if}
      {#if scene.overDepthMm > 0 && scene.joinY >= scene.bedY - 0.5}
        <line
          x1={scene.lineX}
          y1={scene.bedY}
          x2={shotAt(rig.hooklength.lengthMm).x}
          y2={scene.bedY}
          stroke="#102027"
          stroke-width={lineStrokePx(rig.mainline.diameterMm, scene.pxPerMm)}
        />
      {/if}
      <ellipse cx={shotAt(rig.hooklength.lengthMm).x} cy={scene.joinY - 3} rx="3.2" ry="4.2" fill="none" stroke="#1c2a30" stroke-width="1.1" />
      <ellipse cx={shotAt(rig.hooklength.lengthMm).x} cy={scene.joinY + 3} rx="3.2" ry="4.2" fill="none" stroke="#245246" stroke-width="1.1" />
      {#if scene.overDepthMm > 0}
        <path
          d={scene.joinY < scene.bedY - 0.5
            ? `M ${scene.lineX} ${scene.joinY + 6} L ${scene.lineX} ${scene.bedY} L ${scene.hookX} ${scene.bedY}`
            : `M ${shotAt(rig.hooklength.lengthMm).x} ${scene.bedY} L ${scene.hookX} ${scene.bedY}`}
          fill="none"
          stroke="#245246"
          stroke-width={lineStrokePx(rig.hooklength.line.diameterMm, scene.pxPerMm)}
        />
      {:else}
        <line
          x1={scene.lineX}
          y1={scene.joinY + 6}
          x2={scene.lineX}
          y2={scene.hookY - 8}
          stroke="#245246"
          stroke-width={lineStrokePx(rig.hooklength.line.diameterMm, scene.pxPerMm)}
        />
      {/if}
    </g>

    <g id="rig-shot-{uid}">
      {#each paintShot as shot (shot.id)}
        {@const at = shotAt(shot.positionMm)}
        {@const y = at.y}
        {#if shot.group === "olivette"}
          {@const radii = olivetteRadiiPx(shot.olivetteMarkingG ?? shot.weightG, scene.pxPerMm)}
          <OlivetteMark
            x={at.x}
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
            x={at.x}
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
      {@const at = shotAt(liveMm)}
      {@const y = at.y}
      <g id="rig-live-distance-{uid}" aria-hidden="true">
        <rect x={at.x + 28} y={y - 28} width="78" height="18" rx="4" fill="#102027" opacity="0.92" />
        <text x={at.x + 32} y={y - 15} font-size="11" fill="#f7f1e4">{formatLength(liveMm, rig.displayUnit)}</text>
      </g>
    {/if}

    <g id="rig-hook-{uid}">
      {#if editable && onChangeHook}
        <g
          class="hook-hit"
          class:selected={hookSelected}
          role="button"
          tabindex="0"
          aria-label="Edit hook, size {rig.hook.size}"
          aria-pressed={hookSelected}
          onpointerdown={(event) => {
            event.stopPropagation();
            openHook(event.clientX, event.clientY);
          }}
          onkeydown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              const rect = (event.currentTarget as Element).getBoundingClientRect();
              openHook(rect.left + rect.width / 2, rect.top + rect.height / 2);
              return;
            }
            if (event.key === "Escape") {
              hookSelected = false;
              closePopup();
            }
          }}
        >
          <circle
            cx={scene.overDepthMm > 0 ? scene.hookX + 14 : scene.hookX}
            cy={scene.hookY}
            r={Math.max(hitR, scene.overDepthMm > 0 ? 28 : 24)}
            fill="transparent"
          />
          {#if hookSelected}
            <circle
              class="hook-select"
              cx={scene.hookX}
              cy={scene.hookY}
              r={Math.max(16, 22 * scene.hookScale)}
              fill="none"
              stroke="#f4c14e"
              stroke-width="2.4"
            />
          {/if}
          <RigHook
            x={scene.hookX}
            y={scene.hookY}
            size={rig.hook.size}
            barbed={rig.hook.barb === "barbed"}
            profile={hookProfile}
            drawScale={scene.hookScale}
            angle={scene.overDepthMm > 0 ? OVERDEPTH_HOOK_ANGLE : 0}
            halo={scene.overDepthMm > 0}
            {uid}
          />
        </g>
      {:else}
        <RigHook
          x={scene.hookX}
          y={scene.hookY}
          size={rig.hook.size}
          barbed={rig.hook.barb === "barbed"}
          profile={hookProfile}
          drawScale={scene.hookScale}
          angle={scene.overDepthMm > 0 ? OVERDEPTH_HOOK_ANGLE : 0}
          halo={scene.overDepthMm > 0}
          {uid}
        />
      {/if}
      {#if hookSelected}
        <g data-label-id="hook">
          <rect
            x={scene.hookX - 92}
            y={scene.overDepthMm > 0 ? scene.bedY - 36 : scene.hookY - 22}
            width="64"
            height="18"
            rx="5"
            fill="#f7f4ec"
            stroke="#d5cbb8"
          />
          <text x={scene.hookX - 86} y={scene.overDepthMm > 0 ? scene.bedY - 23 : scene.hookY - 9} font-size="11" fill="#1a2428">Hook {rig.hook.size}</text>
        </g>
      {/if}
    </g>

    <g id="rig-labels-{uid}">
      {#each scene.labels as label (label.id)}
        {@const shotIds = label.shotIds ?? []}
        {@const show =
          Boolean(selectedId && shotIds.includes(selectedId)) ||
          Boolean(draggingId && shotIds.includes(draggingId))}
        {#if show}
          <g data-label-id={label.id}>
            <path
              d={leader(label.anchorY, label.labelY, (label.shotIds?.[0] ? shotAt(rig.shot.find((item) => item.id === label.shotIds?.[0])?.positionMm ?? 0).x : scene.lineX) + 8, (label.shotIds?.[0] ? shotAt(rig.shot.find((item) => item.id === label.shotIds?.[0])?.positionMm ?? 0).x : scene.lineX) + 28)}
              fill="none"
              stroke="#f4efe4"
              stroke-width="1"
              opacity="0.9"
            />
            <rect
              x={(label.shotIds?.[0] ? shotAt(rig.shot.find((item) => item.id === label.shotIds?.[0])?.positionMm ?? 0).x : scene.lineX) + 28}
              y={label.labelY - label.height / 2}
              width="148"
              height={label.height}
              rx="5"
              fill="#f7f4ec"
              stroke="#d5cbb8"
            />
            <text x={(label.shotIds?.[0] ? shotAt(rig.shot.find((item) => item.id === label.shotIds?.[0])?.positionMm ?? 0).x : scene.lineX) + 34} y={label.labelY + 4} font-size="11" fill="#1a2428">{label.text}</text>
          </g>
        {/if}
      {/each}
    </g>
  </svg>

  {#if popup}
    <div
      class="diagram-popup"
      bind:this={popupEl}
      style="left: {popup.left}px; top: {popup.top}px;"
      role="dialog"
      aria-modal="true"
      aria-label={popup.kind === "add" ? "Add shot" : popup.kind === "edit" ? "Edit shot" : "Edit hook"}
    >
      {#if popup.kind === "add"}
        <p class="popup-title">Add shot</p>
        <p class="muted">{formatLength(popup.positionMm, rig.displayUnit)} from the hook</p>
        {#if popup.message}
          <p class="warn" role="status">{popup.message}</p>
        {:else}
          <label>
            Size
            <select bind:value={addSize}>
              {#each SHOT_SIZES as size (size)}
                <option value={size}>{size}</option>
              {/each}
            </select>
          </label>
          <label>
            Count
            <select bind:value={addCount}>
              {#each [1, 2, 3, 4] as count (count)}
                <option value={count}>{count}</option>
              {/each}
            </select>
          </label>
          <div class="popup-actions">
            <button class="primary" type="button" onclick={submitAdd}>Add</button>
            <button type="button" onclick={closePopup}>Cancel</button>
          </div>
        {/if}
      {:else if popup.kind === "edit" && editShot}
        <p class="popup-title">Edit shot</p>
        <p class="muted">{formatLength(editShot.positionMm, rig.displayUnit)} from the hook. Drag to move.</p>
        {#if editShot.group === "olivette"}
          <label>
            Olivette grams ({OLIVETTE_MIN_G}–{OLIVETTE_MAX_G})
            <input inputmode="decimal" bind:value={olivetteText} />
          </label>
          <button type="button" onclick={submitOlivette}>Apply grams</button>
        {:else}
          <label>
            Size
            <select bind:value={editSize} onchange={submitEditSize}>
              {#each SHOT_SIZES as size (size)}
                <option value={size}>{size}</option>
              {/each}
            </select>
          </label>
        {/if}
        <div class="popup-actions">
          <button class="danger" type="button" onclick={() => { const id = editShot.id; closePopup(); selectedId = null; hookSelected = false; onRemove?.(id); }}>
            Remove
          </button>
          <button type="button" onclick={closePopup}>Done</button>
        </div>
      {:else if popup.kind === "hook"}
        <p class="popup-title">Edit hook</p>
        <label>
          Source
          <select bind:value={hookEntry}>
            <option value="library">Generic pattern</option>
            <option value="manual">Typed pattern</option>
          </select>
        </label>
        {#if hookEntry === "library"}
          <label>
            Pattern
            <select bind:value={hookPatternId}>
              {#each LIBRARY_HOOK_PATTERNS as item (item.id)}
                <option value={item.id}>{item.label}</option>
              {/each}
            </select>
          </label>
        {:else}
          <label>
            Pattern, optional
            <input bind:value={hookPatternText} />
          </label>
        {/if}
        <label>
          UK size
          <select bind:value={hookSizeText}>
            {#each HOOK_SIZES as size (size)}
              <option value={String(size)}>{size}</option>
            {/each}
          </select>
        </label>
        <label>
          Barb
          <select bind:value={hookBarb}>
            <option value="barbless">Barbless</option>
            <option value="barbed">Barbed</option>
            <option value="not-stated">Not stated</option>
          </select>
        </label>
        <div class="popup-actions">
          <button class="primary" type="button" onclick={submitHook}>Apply</button>
          <button type="button" onclick={closePopup}>Cancel</button>
        </div>
      {/if}
    </div>
  {/if}

  {#if editable && selectedShot && !draggingId && popup?.kind !== "edit"}
    <p class="diagram-live" aria-live="polite">
      Selected {shotLabel(selectedShot.size, selectedShot.olivetteMarkingG)}, {formatLength(selectedShot.positionMm, rig.displayUnit)} from the hook. Arrow keys move it. Enter opens the edit popup.
    </p>
  {:else if editable && draggingId && liveMm !== null}
    <p class="diagram-live" aria-live="polite">{formatLength(liveMm, rig.displayUnit)} from the hook</p>
  {:else if editable && hookSelected && popup?.kind !== "hook"}
    <p class="diagram-live" aria-live="polite">Selected hook, size {rig.hook.size}. Enter opens the edit popup.</p>
  {:else if editable}
    <p class="diagram-live muted">Tap the line to add shot. Tap a shot to edit or remove it. Tap the hook to change the hook.</p>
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

  .hook-hit {
    cursor: pointer;
    touch-action: manipulation;
    outline: none;
  }

  .hook-hit:focus-visible .hook-select {
    stroke: #f7fdff;
    stroke-width: 2;
  }

  .diagram-popup {
    position: absolute;
    z-index: 4;
    width: min(240px, calc(100% - 8px));
    display: grid;
    gap: 0.55rem;
    padding: 0.75rem;
    border: 1px solid var(--stroke, #cfc4b0);
    border-radius: 12px;
    background: var(--card, #fffaf2);
    box-shadow: var(--shadow, 0 10px 30px rgba(20, 24, 28, 0.18));
  }

  .popup-title {
    margin: 0;
    font-weight: 650;
  }

  .popup-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .diagram-popup :global(button),
  .diagram-popup :global(select),
  .diagram-popup :global(input) {
    min-height: 44px;
  }

  .diagram-popup :global(button.danger) {
    border-color: #7a1f1f;
    color: #7a1f1f;
    background: #fff6f4;
  }

  .diagram-live {
    margin: 0.45rem 0 0;
    font-size: 0.95rem;
  }
</style>
