import type { Rig, ShotItem } from "../../engine/index.js";
import { buildScene, yForDepth, type RigScene } from "../graphics/rig-geometry.js";
import { bandForDepth, biteAt, introAt, shotFall, type BiteKind, type IntroPose, type MotionPhase } from "./motion.js";
import { idleBob } from "./water.js";

export interface Point {
  x: number;
  y: number;
}

export interface ShotPose extends Point {
  id: string;
}

export interface AnimationPose {
  phase: MotionPhase;
  floatTop: number;
  floatX: number;
  rotationDeg: number;
  pivotX: number;
  pivotY: number;
  stemTip: Point;
  shots: ShotPose[];
  join: Point;
  hook: Point;
  linePath: string;
  labelsVisible: boolean;
  tipUnder: boolean;
  captionPhase: MotionPhase;
}

export interface PoseInput {
  rig: Rig;
  scene: RigScene;
  elapsedMs: number;
  reducedMotion: boolean;
  playing: boolean;
  waterPhase: number;
  bite: { kind: BiteKind; elapsedMs: number } | null;
  heldUnder: boolean;
}

function rotate(point: Point, pivot: Point, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - pivot.x;
  const dy = point.y - pivot.y;
  return {
    x: pivot.x + dx * cos - dy * sin,
    y: pivot.y + dx * sin + dy * cos,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeSwing(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function orderedShot(shot: readonly ShotItem[]): ShotItem[] {
  return [...shot].sort((a, b) => b.positionMm - a.positionMm || a.id.localeCompare(b.id));
}

export function sceneFor(rig: Rig): RigScene {
  return buildScene(rig, 360);
}

/**
 * Side-on pose for one moment.
 * Shot stay on the line: each shot sits on the polyline from the stem to the hook.
 */
export function poseAt(input: PoseInput): AnimationPose {
  const { rig, scene, reducedMotion } = input;
  const bandIntro = introAt(input.elapsedMs, bandForDepth(rig.depthMm), reducedMotion);
  const intro: IntroPose = input.heldUnder && !input.bite
    ? { phase: "held", fall: 1, rotationDeg: 0, heightBlend: 1, settle: 0 }
    : bandIntro;

  const settledTop = scene.floatTop;
  const bodyCentreOffset = scene.float.bristleLength + scene.float.bodyLength * 0.45;
  const laidTop = scene.waterY - bodyCentreOffset;
  const settleTravel = scene.float.bristleLength * 0.08;
  let floatTop = lerp(laidTop, settledTop, intro.heightBlend) + intro.settle * settleTravel;
  let floatX = scene.lineX;
  let phase = intro.phase;
  let bob = 0;

  if (intro.phase === "settled" && input.playing && !reducedMotion && !input.heldUnder && !input.bite) {
    bob = idleBob(input.waterPhase, 1.7);
    floatTop += bob;
  }

  if (input.heldUnder && !input.bite) {
    floatTop = scene.waterY + 8;
    phase = "held";
  }

  if (input.bite) {
    const bite = biteAt(input.bite.kind, input.bite.elapsedMs, scene.float.bristleLength, reducedMotion);
    floatTop = settledTop + bite.y;
    floatX = scene.lineX + bite.x;
    phase = bite.held ? "held" : bite.done ? "settled" : "bite";
  }

  const rotationDeg = input.bite || input.heldUnder ? 0 : intro.rotationDeg;
  let pivot = { x: floatX, y: floatTop + bodyCentreOffset };
  const uprightStem = {
    x: floatX,
    y: floatTop + scene.float.totalLength,
  };
  const stemTip = rotate(uprightStem, pivot, rotationDeg);
  const stemTop = rotate(
    { x: floatX, y: floatTop + scene.float.bristleLength + scene.float.bodyLength },
    pivot,
    rotationDeg,
  );

  const shots = orderedShot(rig.shot);
  const shotPoses: ShotPose[] = shots.map((shot, index) => {
    const settled = {
      x: scene.lineX,
      y: yForDepth(shot.positionMm, rig.depthMm, scene.waterY, scene.hookY),
    };
    const laid = {
      // A short bunch under the stem stays on a phone-width card.
      // The string then falls to the settled depths.
      x: stemTip.x + 8,
      y: scene.waterY + 12 + index * 11,
    };
    const done = input.bite || input.heldUnder || reducedMotion;
    // One shared swing keeps the string ordered. Vertical fall can stagger,
    // so the upper shot lead without the line crossing itself.
    const swing = done ? 1 : easeSwing(intro.fall);
    const fall = done ? 1 : shotFall(intro.fall, index, shots.length);
    const x = lerp(laid.x, settled.x + (floatX - scene.lineX), swing);
    const y = lerp(laid.y, settled.y + bob, fall);
    return { id: shot.id, x, y };
  });

  for (let i = 1; i < shotPoses.length; i += 1) {
    const above = shotPoses[i - 1]!;
    const shot = shotPoses[i]!;
    if (shot.y < above.y + 15) shot.y = above.y + 15;
  }

  const hookSettled = { x: scene.lineX + (floatX - scene.lineX), y: scene.hookY + bob };
  const hookLaid = {
    x: stemTip.x + 8,
    y: scene.waterY + 12 + shots.length * 11 + 18,
  };
  const hookFall = input.bite || input.heldUnder || reducedMotion ? 1 : easeSwing(intro.fall);
  const lastShot = shotPoses[shotPoses.length - 1];
  const hook = {
    x: lerp(hookLaid.x, hookSettled.x, hookFall),
    y: Math.max(lerp(hookLaid.y, hookSettled.y, hookFall), (lastShot?.y ?? hookLaid.y) + 16),
  };
  const joinSettled = {
    x: hookSettled.x,
    y: yForDepth(rig.hooklength.lengthMm, rig.depthMm, scene.waterY, scene.hookY) + bob,
  };
  const join = {
    x: lerp(hookLaid.x, joinSettled.x, hookFall),
    y: lerp(scene.waterY + 12, joinSettled.y, hookFall),
  };

  const first = shotPoses[0];
  // While a shot is still beside the stem, leave the stem at that height.
  // Starting at the stem tip would draw a second line back up beside the stem.
  const stemSpan = stemTip.y - stemTop.y;
  const leave =
    first && stemSpan > 4 && first.y < stemTip.y - 2 && first.y > stemTop.y
      ? {
          x: stemTop.x + ((first.y - stemTop.y) / stemSpan) * (stemTip.x - stemTop.x),
          y: first.y,
        }
      : { x: stemTip.x, y: stemTip.y };
  const points = [leave, ...shotPoses, join, hook];
  const bristleTip = rotate({ x: floatX, y: floatTop }, pivot, rotationDeg);
  let shift = 0;
  // Keep the laid float in frame, then keep the trailing shot and hook inside
  // the right edge. A long stem laid sideways can otherwise push the hook off the card.
  const leftMost = Math.min(bristleTip.x - scene.float.bristleWidth - 4, stemTop.x, floatX);
  if (leftMost < 18) shift += 18 - leftMost;
  if (shift !== 0) {
    floatX += shift;
    stemTip.x += shift;
    stemTop.x += shift;
    leave.x += shift;
  }
  const right = scene.width - 14;
  const trail = [...shotPoses, join, hook];
  const trailMax = Math.max(...trail.map((point) => point.x));
  if (trailMax > right) {
    const trailMin = stemTip.x + 6;
    const span = Math.max(1, trailMax - trailMin);
    const fit = Math.max(8, right - trailMin);
    for (const point of trail) {
      point.x = trailMin + ((point.x - trailMin) / span) * fit;
    }
  }

  const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");

  return {
    phase,
    floatTop,
    floatX,
    rotationDeg,
    pivotX: pivot.x + shift,
    pivotY: pivot.y,
    stemTip,
    shots: shotPoses,
    join,
    hook,
    linePath,
    labelsVisible: hookFall > 0.92 && Math.abs(rotationDeg) < 4,
    tipUnder: floatTop >= scene.waterY - 0.4,
    captionPhase: phase,
  };
}

export function floatTransform(pose: AnimationPose): string {
  return `translate(${pose.floatX.toFixed(2)} ${pose.floatTop.toFixed(2)}) rotate(${pose.rotationDeg.toFixed(2)} 0 ${(pose.pivotY - pose.floatTop).toFixed(2)})`;
}
