import { toMg } from "./grams.js";
import { SHOT_WEIGHTS_G, type ShotSize } from "./shot-scale.js";

export interface Fill {
  sizes: ShotSize[];
  totalMg: number;
}

function weightMg(size: ShotSize): number {
  return toMg(SHOT_WEIGHTS_G[size]);
}

function better(candidate: ShotSize[], incumbent: ShotSize[] | undefined): boolean {
  if (!incumbent) return true;
  if (candidate.length !== incumbent.length) return candidate.length < incumbent.length;
  const a = [...candidate].sort((x, y) => weightMg(y) - weightMg(x) || x.localeCompare(y));
  const b = [...incumbent].sort((x, y) => weightMg(y) - weightMg(x) || x.localeCompare(y));
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (!left || !right) break;
    const diff = weightMg(left) - weightMg(right);
    if (diff !== 0) return diff > 0;
    if (left !== right) return left < right;
  }
  return false;
}

/**
 * Largest total at or under the budget, using only the given sizes.
 * Ties prefer fewer shot, then larger shot.
 */
export function fillBudget(budgetMg: number, sizes: readonly ShotSize[]): Fill {
  if (budgetMg <= 0 || sizes.length === 0) return { sizes: [], totalMg: 0 };

  const choice: Array<ShotSize[] | undefined> = new Array(budgetMg + 1);
  choice[0] = [];

  for (let total = 0; total <= budgetMg; total += 1) {
    const current = choice[total];
    if (!current) continue;
    for (const size of sizes) {
      const next = total + weightMg(size);
      if (next > budgetMg) continue;
      const candidate = [...current, size];
      if (better(candidate, choice[next])) choice[next] = candidate;
    }
  }

  for (let total = budgetMg; total >= 0; total -= 1) {
    const sizesAt = choice[total];
    if (sizesAt && sizesAt.length > 0) {
      return { sizes: sizesAt, totalMg: total };
    }
  }
  return { sizes: [], totalMg: 0 };
}

export function usesSizeHeavierThanNo8(sizes: readonly ShotSize[]): boolean {
  const limit = weightMg("No. 8");
  return sizes.some((size) => weightMg(size) > limit);
}
