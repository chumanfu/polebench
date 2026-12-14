export interface CurvePoint {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Distance from a point to the infinite line through a and b. */
export function chordDeviation(point: CurvePoint, a: CurvePoint, b: CurvePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return Math.hypot(point.x - a.x, point.y - a.y);
  return Math.abs((point.x - a.x) * dy - (point.y - a.y) * dx) / length;
}

export function maxChordDeviation(samples: readonly CurvePoint[], a: CurvePoint, b: CurvePoint): number {
  let best = 0;
  for (const sample of samples) best = Math.max(best, chordDeviation(sample, a, b));
  return best;
}

/**
 * Points strictly between a and b on a shallow catenary-like belly.
 * The belly bows toward the trail side (+x) so a falling string reads as a curve.
 */
export function sagBetween(a: CurvePoint, b: CurvePoint, sag: number, steps = 4): CurvePoint[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1 || sag <= 0.05 || steps < 2) return [];
  let px = -dy / length;
  let py = dx / length;
  if (px < 0) {
    px = -px;
    py = -py;
  }
  const points: CurvePoint[] = [];
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    // 4t(1-t) peaks at the midpoint, the way a slack span hangs.
    const bow = sag * 4 * t * (1 - t);
    points.push({
      x: a.x + dx * t + px * bow,
      y: a.y + dy * t + py * bow,
    });
  }
  return points;
}

/**
 * How far a span bows.
 * A falling string is slack and curved. At the end the line is nearly taut,
 * but a gentle sag is still drawn so the settled line is not a ruler.
 */
export function spanSag(
  a: CurvePoint,
  b: CurvePoint,
  options: { settled: boolean; fall: number; lineMm: number; hooklengthMm: number },
): number {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 6) return 0.4;
  const flex = clamp(1.2 - Math.max(0, options.lineMm - 0.1) * 1.8, 0.75, 1.25);
  const hook = 1 + clamp((options.hooklengthMm - 80) / 400, 0, 0.35);
  if (options.settled) {
    return clamp((1.15 + length * 0.01) * flex, 1.3, 3.4);
  }
  const slack = 1 - clamp(options.fall, 0, 1);
  return clamp((8 + length * 0.14) * (0.62 + 0.7 * slack) * flex * hook, 7, 28);
}

/** Sample an SVG path made of M, L, Q and C commands. */
export function samplePath(d: string, curveSteps = 6): CurvePoint[] {
  const tokens = d.match(/[MLQC]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const points: CurvePoint[] = [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M" || cmd === "L") {
      cx = num();
      cy = num();
      points.push({ x: cx, y: cy });
      continue;
    }
    if (cmd === "Q") {
      const x1 = num();
      const y1 = num();
      const x = num();
      const y = num();
      for (let s = 1; s <= curveSteps; s += 1) {
        const t = s / curveSteps;
        const u = 1 - t;
        points.push({
          x: u * u * cx + 2 * u * t * x1 + t * t * x,
          y: u * u * cy + 2 * u * t * y1 + t * t * y,
        });
      }
      cx = x;
      cy = y;
      continue;
    }
    if (cmd === "C") {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      const x = num();
      const y = num();
      for (let s = 1; s <= curveSteps; s += 1) {
        const t = s / curveSteps;
        const u = 1 - t;
        points.push({
          x: u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          y: u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        });
      }
      cx = x;
      cy = y;
    }
  }
  return points;
}

export function pathBetween(samples: readonly CurvePoint[], a: CurvePoint, b: CurvePoint): CurvePoint[] {
  const near = (point: CurvePoint, target: CurvePoint) => Math.hypot(point.x - target.x, point.y - target.y) < 1.2;
  let start = samples.findIndex((point) => near(point, a));
  let end = samples.findIndex((point, index) => index > start && near(point, b));
  if (start < 0) start = 0;
  if (end < 0) end = samples.length - 1;
  return samples.slice(start, end + 1);
}
