import type { BuilderSession, SavedRigRecord } from "./session.js";
import { createSession } from "./session.js";

const DB_NAME = "polebench";
const DB_VERSION = 1;
const SESSION_KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("session")) db.createObjectStore("session");
      if (!db.objectStoreNames.contains("rigs")) db.createObjectStore("rigs", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB could not be opened."));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

export async function loadSession(): Promise<BuilderSession | null> {
  const db = await openDb();
  try {
    const tx = db.transaction("session", "readonly");
    const stored = await requestToPromise(tx.objectStore("session").get(SESSION_KEY));
    if (!stored || typeof stored !== "object") return null;
    return stored as BuilderSession;
  } finally {
    db.close();
  }
}

export async function saveSession(session: BuilderSession): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction("session", "readwrite");
    await requestToPromise(tx.objectStore("session").put(JSON.parse(JSON.stringify(session)), SESSION_KEY));
  } finally {
    db.close();
  }
}

export async function listSavedRigs(): Promise<SavedRigRecord[]> {
  const db = await openDb();
  try {
    const tx = db.transaction("rigs", "readonly");
    const rows = await requestToPromise(tx.objectStore("rigs").getAll());
    return (rows as SavedRigRecord[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export async function saveNamedRig(session: BuilderSession, name: string): Promise<SavedRigRecord> {
  if (!session.rig) throw new Error("There is no rig to save.");
  const trimmed = name.trim() || "Untitled rig";
  const record: SavedRigRecord = {
    id: session.savedId ?? crypto.randomUUID(),
    name: trimmed,
    rig: { ...session.rig, name: trimmed, updatedAt: new Date().toISOString() },
    updatedAt: new Date().toISOString(),
  };
  const db = await openDb();
  try {
    const tx = db.transaction("rigs", "readwrite");
    await requestToPromise(tx.objectStore("rigs").put(JSON.parse(JSON.stringify(record))));
  } finally {
    db.close();
  }
  return record;
}

export async function deleteSavedRig(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction("rigs", "readwrite");
    await requestToPromise(tx.objectStore("rigs").delete(id));
  } finally {
    db.close();
  }
}

export async function clearSession(): Promise<void> {
  await saveSession(createSession());
}
