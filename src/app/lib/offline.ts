export const FIRST_LOAD_OFFLINE =
  "One connection is needed the first time PoleBench opens. After that, the builder works with no signal.";

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export async function hasCachedApp(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const keys = await caches.keys();
  return keys.length > 0;
}

export async function needsFirstConnection(): Promise<boolean> {
  if (!isOffline()) return false;
  return !(await hasCachedApp());
}
