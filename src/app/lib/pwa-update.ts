import { registerSW } from "virtual:pwa-register";
import { UPDATE_CHECK_MS } from "./pwa-copy.js";

type Listener = () => void;

let needRefresh = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<Listener>();

function notify() {
  for (const listener of listeners) listener();
}

function markUpdate() {
  if (needRefresh) return;
  needRefresh = true;
  notify();
}

export function updateAvailable(): boolean {
  return needRefresh;
}

export function subscribeUpdate(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function applyUpdate(): Promise<void> {
  if (updateSW) {
    await updateSW(true);
    return;
  }
  window.location.reload();
}

function watchRegistration(registration: ServiceWorkerRegistration | undefined) {
  if (!registration) return;

  const check = () => {
    void registration.update().catch(() => undefined);
  };

  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    const replacing = Boolean(registration.active);
    if (!installing || !replacing) return;
    installing.addEventListener("statechange", () => {
      if (installing.state === "installed") markUpdate();
    });
  });

  window.setInterval(check, UPDATE_CHECK_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
  window.addEventListener("focus", check);
  check();
}

export function startPwaUpdates() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      markUpdate();
    },
    onRegisteredSW(_swUrl, registration) {
      watchRegistration(registration);
    },
  });

  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) markUpdate();
  });
}
