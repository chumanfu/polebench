import type { ShotItem, ShotSize } from "../../engine/index.js";

export interface LabelBox {
  id: string;
  /** Vertical centre of the shot, or of the group, in drawing units. */
  anchorY: number;
  text: string;
  height: number;
  /** Shots that share this label. */
  shotIds?: string[];
}

export interface PlacedLabel extends LabelBox {
  /** Vertical centre of the label after spacing. */
  labelY: number;
}

export interface LayoutBounds {
  top: number;
  bottom: number;
  /** Minimum gap between the edges of neighbouring labels. */
  gap: number;
}

export interface ShotCallout {
  id: string;
  shotIds: string[];
  anchorY: number;
  text: string;
}

const TOUCH_MM = 16;
const DENSE_GAP_MM = 70;

function sizeName(shot: ShotItem): string {
  if (shot.group === "olivette") {
    const grams = shot.olivetteMarkingG ?? shot.weightG;
    return `olivette ${grams.toFixed(2)} g`;
  }
  return shot.size ?? "shot";
}

function countLabel(shots: ShotItem[], prefix: string): string {
  const counts = new Map<string, number>();
  for (const shot of shots) {
    const name = sizeName(shot);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const parts = [...counts.entries()].map(([name, count]) =>
    count === 1 ? name : `${count} × ${name}`,
  );
  const body = parts.join(" + ");
  return prefix ? `${prefix} ${body}` : body;
}

function sameSize(a: ShotItem, b: ShotItem): boolean {
  return sizeName(a) === sizeName(b) && a.group === b.group;
}

/**
 * Group shot that cannot carry separate labels: a touching bulk, and a dense
 * run of the same dropper or strung size. Olivettes and locking shot stay
 * separate so the lock is still visible.
 */
export function groupShotCallouts(
  shot: readonly ShotItem[],
  yFor: (positionMm: number) => number,
): ShotCallout[] {
  const ordered = [...shot].sort((a, b) => b.positionMm - a.positionMm || a.id.localeCompare(b.id));
  const callouts: ShotCallout[] = [];
  let index = 0;

  while (index < ordered.length) {
    const first = ordered[index];
    if (!first) break;
    const run: ShotItem[] = [first];
    let next = index + 1;

    const bulkRun = first.group === "bulk";
    const denseCandidate = first.group === "dropper" || first.group === "strung";

    while (next < ordered.length) {
      const prev = run[run.length - 1];
      const candidate = ordered[next];
      if (!prev || !candidate) break;
      const gap = prev.positionMm - candidate.positionMm;
      const touchingBulk = bulkRun && candidate.group === "bulk" && gap <= TOUCH_MM;
      const dense =
        denseCandidate &&
        sameSize(prev, candidate) &&
        gap <= DENSE_GAP_MM &&
        (candidate.group === "dropper" || candidate.group === "strung");
      if (!touchingBulk && !dense) break;
      run.push(candidate);
      next += 1;
    }

    const denseGroup = denseCandidate && run.length >= 3;
    const grouped = bulkRun || denseGroup;
    if (grouped && run.length > 1) {
      const prefix = bulkRun ? "bulk" : first.group === "strung" ? "strung" : "droppers";
      const anchorY = run.reduce((sum, item) => sum + yFor(item.positionMm), 0) / run.length;
      callouts.push({
        id: run.map((item) => item.id).join("+"),
        shotIds: run.map((item) => item.id),
        anchorY,
        text: countLabel(run, prefix),
      });
      index = next;
      continue;
    }

    const text =
      first.group === "locking"
        ? `${sizeName(first)} lock`
        : first.group === "bulk"
          ? `bulk ${sizeName(first)}`
          : sizeName(first);
    callouts.push({
      id: first.id,
      shotIds: [first.id],
      anchorY: yFor(first.positionMm),
      text,
    });
    index += 1;
  }

  return callouts;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Place labels in one column. Each label starts at its shot, then neighbours
 * are pushed apart until every pair keeps `gap` between the boxes. Order is
 * preserved, so a higher shot stays above a lower one.
 */
export function layoutLabels(items: readonly LabelBox[], bounds: LayoutBounds): PlacedLabel[] {
  if (items.length === 0) return [];

  const sorted = items
    .map((item, order) => ({ item, order }))
    .sort((a, b) => a.item.anchorY - b.item.anchorY || a.order - b.order);

  const heights = sorted.map((entry) => entry.item.height);
  const gap = Math.max(0, bounds.gap);
  const span = bounds.bottom - bounds.top;
  const needed =
    heights.reduce((sum, height) => sum + height, 0) + gap * Math.max(0, heights.length - 1);
  const scale = needed > span && needed > 0 ? span / needed : 1;
  const usedGap = gap * scale;
  const usedHeights = heights.map((height) => height * scale);

  const centres = sorted.map((entry) => entry.item.anchorY);
  const half = (i: number) => (usedHeights[i] ?? 0) / 2;
  const centreAt = (i: number) => centres[i] ?? 0;

  for (let i = 0; i < centres.length; i += 1) {
    const minCentre =
      i === 0 ? bounds.top + half(i) : centreAt(i - 1) + half(i - 1) + usedGap + half(i);
    centres[i] = Math.max(centreAt(i), minCentre);
  }

  const last = centres.length - 1;
  const lastBottom = centreAt(last) + half(last);
  if (lastBottom > bounds.bottom) {
    const shift = lastBottom - bounds.bottom;
    for (let i = 0; i < centres.length; i += 1) centres[i] = centreAt(i) - shift;
  }

  for (let i = centres.length - 1; i >= 0; i -= 1) {
    const maxCentre =
      i === centres.length - 1
        ? bounds.bottom - half(i)
        : centreAt(i + 1) - half(i + 1) - usedGap - half(i);
    centres[i] = Math.min(centreAt(i), maxCentre);
  }

  const firstTop = centreAt(0) - half(0);
  if (firstTop < bounds.top) {
    const shift = bounds.top - firstTop;
    for (let i = 0; i < centres.length; i += 1) centres[i] = centreAt(i) + shift;
  }

  return sorted.map((entry, i) => {
    const height = usedHeights[i] ?? entry.item.height;
    return {
      ...entry.item,
      height,
      labelY: clamp(centreAt(i), bounds.top + height / 2, bounds.bottom - height / 2),
    };
  });
}

export function labelsOverlap(labels: readonly PlacedLabel[], gap = 0): boolean {
  const sorted = [...labels].sort((a, b) => a.labelY - b.labelY);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    if (!prev || !next) continue;
    const prevBottom = prev.labelY + prev.height / 2;
    const nextTop = next.labelY - next.height / 2;
    if (nextTop + 1e-6 < prevBottom + gap) return true;
  }
  return false;
}

export function shotSizeRank(size: ShotSize | undefined): number {
  if (!size) return 4;
  const order: ShotSize[] = [
    "No. 13",
    "No. 12",
    "No. 11",
    "No. 10",
    "No. 9",
    "No. 8",
    "No. 6",
    "No. 4",
    "No. 3",
    "No. 1",
    "BB",
    "AAA",
    "SSG",
  ];
  const index = order.indexOf(size);
  return index < 0 ? 4 : index;
}
