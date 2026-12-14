export type ResultView = "drawing" | "animation";

const KEY = "polebench.resultView";

export function isResultView(value: string | null): value is ResultView {
  return value === "drawing" || value === "animation";
}

export function loadResultView(): ResultView {
  try {
    const stored = localStorage.getItem(KEY);
    return isResultView(stored) ? stored : "drawing";
  } catch {
    return "drawing";
  }
}

export function saveResultView(view: ResultView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // A private window can refuse storage. The screen still switches for this visit.
  }
}
