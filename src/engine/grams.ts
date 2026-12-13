/** Store and compare weights as integer thousandths of a gram. */
export function toMg(grams: number): number {
  return Math.round(grams * 1000);
}

export function fromMg(mg: number): number {
  return mg / 1000;
}

export function roundGrams(grams: number): number {
  return fromMg(toMg(grams));
}

/** Display rounding to 0.01 g. The engine keeps the unrounded figure. */
export function displayGrams(grams: number): number {
  return Math.round(grams * 100) / 100;
}

export function sumGrams(weights: readonly number[]): number {
  let mg = 0;
  for (const weight of weights) mg += toMg(weight);
  return fromMg(mg);
}
