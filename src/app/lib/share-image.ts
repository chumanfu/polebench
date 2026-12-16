import { checkBuoyancy, type Rig } from "../../engine/index.js";
import { formatGrams, formatLength, formatState, patternLabel, shotLabel } from "./format.js";
import { displayShareName } from "./share-codec.js";

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The drawing could not be drawn onto the share image."));
    image.src = url;
  });
}

export function shareImageFileName(rig: Rig): string {
  const slug = displayShareName(rig.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `polebench-${slug || "rig"}.png`;
}

export async function renderShareImage(rig: Rig, diagram: SVGSVGElement | null): Promise<Blob> {
  const buoyancy = checkBuoyancy(rig.shot, rig.float.capacityG, rig.allowanceG);
  const width = 720;
  const pad = 28;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw a share image.");

  ctx.font = "22px Segoe UI, system-ui, sans-serif";
  const textWidth = width - pad * 2;
  const name = displayShareName(rig.name);
  const lines = [
    name,
    `Float ${formatGrams(rig.float.capacityG, 3)}${rig.float.rating ? ` · rating ${rig.float.rating}` : ""}`,
    `Mainline ${rig.mainline.diameterMm} mm · hooklength ${formatLength(rig.hooklength.lengthMm, rig.displayUnit)} of ${rig.hooklength.line.diameterMm} mm`,
    `Hook ${rig.hook.size}${rig.hook.pattern ? ` · ${rig.hook.pattern}` : ""} · ${rig.hook.barb}`,
    `Swim ${formatLength(rig.swimDepthMm, rig.displayUnit)} · fishing ${formatLength(rig.depthMm, rig.displayUnit)} · ${patternLabel(rig.pattern)}`,
    formatState(buoyancy.state, buoyancy.gramsShortG, buoyancy.gramsOverG),
  ];
  if (rig.notes?.bait) lines.push(`Bait: ${rig.notes.bait}`);
  if (rig.notes?.venue) lines.push(`Venue: ${rig.notes.venue}`);

  const wrapped = lines.flatMap((line, index) => {
    ctx.font = index === 0 ? "700 28px Segoe UI, system-ui, sans-serif" : "20px Segoe UI, system-ui, sans-serif";
    return wrapLines(ctx, line, textWidth);
  });

  const shotLines = [...rig.shot]
    .sort((a, b) => b.positionMm - a.positionMm)
    .map(
      (shot) =>
        `${shotLabel(shot.size, shot.olivetteMarkingG)} · ${formatLength(shot.positionMm, rig.displayUnit)} from the hook · ${shot.group}`,
    );

  let drawing: HTMLImageElement | null = null;
  let drawingHeight = 0;
  if (diagram) {
    drawing = await svgToImage(diagram);
    drawingHeight = Math.round((drawing.height / Math.max(drawing.width, 1)) * textWidth);
  }

  const headerHeight = 36 + wrapped.length * 28 + 16;
  const shotsHeight = 32 + shotLines.length * 24;
  const height = pad + headerHeight + shotsHeight + (drawing ? drawingHeight + 24 : 0) + pad + 28;
  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = "#eef3f2";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(12, 12, width - 24, height - 24);

  let y = pad + 8;
  wrapped.forEach((line, index) => {
    ctx.fillStyle = "#102226";
    ctx.font = index === 0 ? "700 28px Segoe UI, system-ui, sans-serif" : "20px Segoe UI, system-ui, sans-serif";
    ctx.fillText(line, pad, y + 22);
    y += index === 0 ? 34 : 26;
  });

  y += 12;
  ctx.font = "700 20px Segoe UI, system-ui, sans-serif";
  ctx.fillText("Shot", pad, y + 20);
  y += 32;
  ctx.font = "18px Segoe UI, system-ui, sans-serif";
  for (const line of shotLines) {
    ctx.fillText(line, pad, y + 18);
    y += 24;
  }

  if (drawing) {
    y += 12;
    ctx.drawImage(drawing, pad, y, textWidth, drawingHeight);
    y += drawingHeight;
  }

  y += 28;
  ctx.fillStyle = "#3d555c";
  ctx.font = "16px Segoe UI, system-ui, sans-serif";
  ctx.fillText("PoleBench · still-water pole rig", pad, y);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The share image could not be created.");
  return blob;
}

export async function shareOrDownloadImage(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" });
  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });
  if (canShareFiles) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return "downloaded";
}
