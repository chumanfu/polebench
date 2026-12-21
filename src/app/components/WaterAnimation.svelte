<script lang="ts">
  import { onMount } from "svelte";
  import { checkBuoyancy, type Rig } from "../../engine/index";
  import { bandForDepth } from "../animation/motion";
  import { floatTransform, introDurationFor, poseAt, sceneFor, type AnimationPose } from "../animation/pose";
  import { surfacePath } from "../animation/water";
  import { hookShape } from "../graphics/hook-profile";
  import { formatLength, formatState } from "../lib/format";
  import OlivetteMark from "./rig/OlivetteMark.svelte";
  import PoleFloat from "./rig/PoleFloat.svelte";
  import RigHook from "./rig/RigHook.svelte";
  import SplitShot from "./rig/SplitShot.svelte";
  import { OVERDEPTH_HOOK_ANGLE, olivetteRadiiPx, shotRadiusPx } from "../graphics/rig-geometry";

  let { rig }: { rig: Rig } = $props();

  const uid = `a${Math.random().toString(36).slice(2, 9)}`;
  const scene = $derived(sceneFor(rig));
  const hookProfile = $derived(hookShape(rig.hook));
  const buoyancy = $derived(checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG));
  const band = $derived(bandForDepth(rig.depthMm));
  const introMs = $derived(introDurationFor(rig));

  let reducedMotion = $state(false);
  let playing = $state(true);
  let elapsedMs = $state(0);
  let waterPhase = $state(0);
  let lastRigKey = $state("");

  const pose = $derived.by((): AnimationPose =>
    poseAt({
      rig,
      scene,
      elapsedMs,
      reducedMotion,
      playing: playing && !reducedMotion,
      waterPhase,
    }),
  );

  const caption = $derived.by(() => {
    if (pose.phase === "laid") return "Laid on the water. The float is not upright yet.";
    if (pose.phase === "cocking") return "Cocking. The bulk swings down first; lighter shot and the hooklength follow.";
    if (pose.phase === "settling") return "The bulk has pulled taut. The float dips while the hooklength still flutters.";
    return formatState(buoyancy.state, buoyancy.gramsShortG, buoyancy.gramsOverG);
  });

  function rigKey(next: Rig): string {
    return JSON.stringify({
      depth: next.depthMm,
      swim: next.swimDepthMm,
      capacity: next.float.capacityG,
      float: next.float.libraryId ?? next.float.shape ?? "",
      hook: next.hook.size,
      hooklength: next.hooklength.lengthMm,
      pattern: next.pattern,
      shot: next.shot.map((shot) => [shot.id, shot.positionMm, shot.weightG, shot.group]),
    });
  }

  $effect(() => {
    const key = rigKey(rig);
    if (lastRigKey && key !== lastRigKey) {
      elapsedMs = reducedMotion ? introMs : 0;
    }
    lastRigKey = key;
  });

  onMount(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedMotion = media.matches;
      if (reducedMotion) {
        elapsedMs = introDurationFor(rig);
        playing = false;
      }
    };
    sync();
    media.addEventListener("change", sync);

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (playing && !reducedMotion && document.visibilityState === "visible") {
        elapsedMs += dt;
        waterPhase += dt * 0.0022;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", sync);
    };
  });

  function togglePlay() {
    if (reducedMotion) return;
    playing = !playing;
  }

  function replay() {
    waterPhase = 0;
    if (reducedMotion) {
      elapsedMs = introMs;
      playing = false;
      return;
    }
    elapsedMs = 0;
    playing = true;
  }

  function shotById(id: string) {
    return rig.shot.find((shot) => shot.id === id);
  }
</script>

<section class="presentation" aria-label="Still-water presentation">
  <p class="caption" aria-live="polite">{caption}</p>
  <p class="muted">Swim {formatLength(rig.swimDepthMm, rig.displayUnit)}. Fishing {formatLength(rig.depthMm, rig.displayUnit)} (main line {formatLength(rig.depthMm - rig.hooklength.lengthMm, rig.displayUnit)} + hooklength {formatLength(rig.hooklength.lengthMm, rig.displayUnit)}). The settled height follows the shot already on the rig.</p>
  {#if reducedMotion}
    <p class="muted">Reduced motion is on. The end pose is shown without the travel.</p>
  {/if}

  <div class="row controls">
    <button type="button" onclick={togglePlay} disabled={reducedMotion}>{playing && !reducedMotion ? "Pause" : "Play"}</button>
    <button type="button" onclick={replay}>Replay cocking</button>
  </div>

  <svg
    class="diagram animation"
    viewBox="0 0 {scene.width} {scene.height}"
    role="img"
    aria-label="Side-on water animation, swim {formatLength(rig.swimDepthMm, rig.displayUnit)}, fishing {formatLength(rig.depthMm, rig.displayUnit)}"
    data-phase={pose.phase}
    data-presentation={buoyancy.state}
    data-band={band}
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
      <clipPath id="under-{uid}">
        <rect x="0" y={scene.waterY} width={scene.width} height={scene.height - scene.waterY} />
      </clipPath>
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
      <text x="28" y={scene.waterY - 8} font-size="11" fill="#1a4250">0</text>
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

    <g transform={floatTransform(pose)}>
      <PoleFloat metrics={scene.float} x={0} top={0} {uid} />
    </g>

    <g id="rig-line-{uid}">
      <path d={pose.linePath} fill="none" stroke="#102027" stroke-width="1.6" stroke-linejoin="round" />
      <ellipse cx={pose.join.x} cy={pose.join.y - 3} rx="3.2" ry="4.2" fill="none" stroke="#1c2a30" stroke-width="1.1" />
      <ellipse cx={pose.join.x} cy={pose.join.y + 3} rx="3.2" ry="4.2" fill="none" stroke="#245246" stroke-width="1.1" />
    </g>

    <g id="rig-shot-{uid}">
      {#each pose.shots as shotPose (shotPose.id)}
        {@const shot = shotById(shotPose.id)}
        {#if shot?.group === "olivette"}
          {@const radii = olivetteRadiiPx(shot.olivetteMarkingG ?? shot.weightG, scene.pxPerMm)}
          <OlivetteMark x={shotPose.x} y={shotPose.y} rx={radii.rx} ry={radii.ry} shotId={shot.id} label={shot.id} />
        {:else if shot}
          <SplitShot x={shotPose.x} y={shotPose.y} r={shotRadiusPx(shot, scene.pxPerMm)} shotId={shot.id} label={shot.id} />
        {/if}
      {/each}
    </g>

    <g id="rig-hook-{uid}">
      <RigHook
        x={pose.hook.x}
        y={pose.hook.y}
        size={rig.hook.size}
        barbed={rig.hook.barb === "barbed"}
        profile={hookProfile}
        drawScale={scene.hookScale}
        angle={scene.overDepthMm > 0 && Math.hypot(pose.hook.x - scene.hookX - (pose.floatX - scene.lineX), pose.hook.y - scene.bedY) < 6 ? OVERDEPTH_HOOK_ANGLE : 0}
        halo={scene.overDepthMm > 0 && Math.hypot(pose.hook.x - scene.hookX - (pose.floatX - scene.lineX), pose.hook.y - scene.bedY) < 6}
        {uid}
      />
    </g>

    <g id="rig-waterline-{uid}">
      <rect x="0" y={scene.waterY} width={scene.width} height={scene.height - scene.waterY} fill="#1d5c6c" opacity="0.16" />
      <path
        d={surfacePath(scene.width, scene.waterY, reducedMotion || !playing ? 0 : waterPhase, reducedMotion || !playing ? 0 : 1.5)}
        fill="none"
        stroke="#f4fbfc"
        stroke-width="2.4"
      />
      <ellipse
        cx={pose.floatX}
        cy={scene.waterY}
        rx={Math.max(5, scene.float.bristleWidth * 1.8)}
        ry="2.2"
        fill="none"
        stroke="#f7fdff"
        stroke-width="1"
        opacity={pose.rotationDeg > 12 ? 0.25 : 0.9}
      />
    </g>

    <!-- Line last, so the surface stroke cannot open a gap in it. -->
    <path
      d={pose.linePath}
      fill="none"
      stroke="#102027"
      stroke-width="1.7"
      stroke-linejoin="round"
      stroke-linecap="round"
    />

  </svg>
</section>

<style>
  .presentation {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .caption {
    margin: 0;
    font-weight: 650;
  }

  .controls button {
    flex: 1 1 8.5rem;
  }
</style>
