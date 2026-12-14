/** A scalar spring. Drawing units, time in seconds. */
export interface Spring {
  value: number;
  velocity: number;
}

export function createSpring(value: number): Spring {
  return { value, velocity: 0 };
}

/**
 * One semi-implicit Euler step.
 * Stiffness and damping are chosen so a settle finishes inside about a second
 * with at most one small overshoot.
 */
export function stepSpring(
  spring: Spring,
  target: number,
  dtSeconds: number,
  stiffness: number,
  damping: number,
): Spring {
  const dt = Math.min(1 / 30, Math.max(0, dtSeconds));
  const force = (target - spring.value) * stiffness - spring.velocity * damping;
  const velocity = spring.velocity + force * dt;
  const value = spring.value + velocity * dt;
  return { value, velocity };
}

export function springSettled(spring: Spring, target: number, positionEps = 0.35, velocityEps = 1.2): boolean {
  return Math.abs(spring.value - target) <= positionEps && Math.abs(spring.velocity) <= velocityEps;
}

/** Count direction changes of the error. A short settle should not keep bouncing. */
export function countOvershoots(samples: readonly number[], target: number): number {
  let previous = 0;
  let changes = 0;
  for (const sample of samples) {
    const error = sample - target;
    const sign = error > 0.05 ? 1 : error < -0.05 ? -1 : 0;
    if (sign !== 0 && previous !== 0 && sign !== previous) changes += 1;
    if (sign !== 0) previous = sign;
  }
  return changes;
}
