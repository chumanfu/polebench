/**
 * Idle surface. Two standing waves, so the line rises and falls in place.
 * There is no horizontal travel, so the water does not read as flow or tow.
 */
export function surfaceOffset(x: number, phase: number, amplitude: number): number {
  const slow = Math.sin(phase) * Math.sin(x * 0.028) * amplitude;
  const fine = Math.sin(phase * 1.35 + 0.8) * Math.sin(x * 0.017 + 1.1) * amplitude * 0.45;
  return slow + fine;
}

export function surfacePath(width: number, waterY: number, phase: number, amplitude: number): string {
  const steps = 12;
  let path = "";
  for (let i = 0; i <= steps; i += 1) {
    const x = (width * i) / steps;
    const y = waterY + surfaceOffset(x, phase, amplitude);
    path += `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return path.trim();
}

/** Idle bob of the float, in drawing units. Vertical only. */
export function idleBob(phase: number, amplitude: number): number {
  return Math.sin(phase) * amplitude + Math.sin(phase * 1.7 + 0.4) * amplitude * 0.35;
}
