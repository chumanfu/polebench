import { migrateRig, type Rig } from "../../engine/index.js";
import { normalizeForm } from "./form.js";
import type { BuilderSession, SavedRigRecord } from "./session.js";
import { createSession } from "./session.js";

function migrateStoredRig(rig: Rig | null): Rig | null {
  if (!rig) return null;
  return migrateRig(rig);
}

function migrateSession(session: BuilderSession): BuilderSession {
  const rig = migrateStoredRig(session.rig);
  return {
    ...session,
    form: normalizeForm(session.form ?? {}, rig),
    rig,
    undoStack: (session.undoStack ?? []).map((item) => migrateRig(item) ?? item),
    redoStack: (session.redoStack ?? []).map((item) => migrateRig(item) ?? item),
  };
}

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
    return migrateSession(stored as BuilderSession);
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
    return (rows as SavedRigRecord[])
      .map((row) => {
        const rig = migrateRig(row.rig);
        return rig ? { ...row, rig } : row;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export function displayName(name: string): string {
  return name.trim() || "Untitled rig";
}

async function putRecord(record: SavedRigRecord): Promise<SavedRigRecord> {
  const db = await openDb();
  try {
    const tx = db.transaction("rigs", "readwrite");
    await requestToPromise(tx.objectStore("rigs").put(JSON.parse(JSON.stringify(record))));
  } finally {
    db.close();
  }
  return record;
}

export async function getSavedRig(id: string): Promise<SavedRigRecord | null> {
  const db = await openDb();
  try {
    const tx = db.transaction("rigs", "readonly");
    const stored = await requestToPromise(tx.objectStore("rigs").get(id));
    if (!stored || typeof stored !== "object") return null;
    const record = stored as SavedRigRecord;
    const rig = migrateRig(record.rig);
    return rig ? { ...record, rig } : record;
  } finally {
    db.close();
  }
}

export async function saveNamedRig(session: BuilderSession, name: string): Promise<SavedRigRecord> {
  if (!session.rig) throw new Error("There is no rig to save.");
  const trimmed = displayName(name);
  const now = new Date().toISOString();
  const record: SavedRigRecord = {
    id: session.savedId ?? crypto.randomUUID(),
    name: trimmed,
    rig: { ...session.rig, name: trimmed, updatedAt: now, ...(session.rig.createdAt ? {} : { createdAt: now }) },
    updatedAt: now,
  };
  return putRecord(record);
}

/**
 * Save the current rig as a second local record. The previously opened save,
 * if any, is left unchanged.
 */
export async function saveAsNamedRig(session: BuilderSession, name: string): Promise<SavedRigRecord> {
  if (!session.rig) throw new Error("There is no rig to save.");
  const trimmed = displayName(name);
  const now = new Date().toISOString();
  const record: SavedRigRecord = {
    id: crypto.randomUUID(),
    name: trimmed,
    rig: { ...session.rig, name: trimmed, createdAt: now, updatedAt: now },
    updatedAt: now,
  };
  return putRecord(record);
}

export async function renameSavedRig(id: string, name: string): Promise<SavedRigRecord> {
  const existing = await getSavedRig(id);
  if (!existing) throw new Error("That saved rig is not on this device.");
  const trimmed = displayName(name);
  const now = new Date().toISOString();
  const record: SavedRigRecord = {
    ...existing,
    name: trimmed,
    rig: { ...existing.rig, name: trimmed, updatedAt: now },
    updatedAt: now,
  };
  return putRecord(record);
}

export function duplicateName(name: string): string {
  const base = displayName(name);
  return base.endsWith(" copy") ? `${base} 2` : `${base} copy`;
}

export async function duplicateSavedRig(id: string): Promise<SavedRigRecord> {
  const existing = await getSavedRig(id);
  if (!existing) throw new Error("That saved rig is not on this device.");
  const now = new Date().toISOString();
  const name = duplicateName(existing.name);
  const record: SavedRigRecord = {
    id: crypto.randomUUID(),
    name,
    rig: {
      ...existing.rig,
      name,
      createdAt: now,
      updatedAt: now,
      shot: existing.rig.shot.map((item) => ({ ...item })),
    },
    updatedAt: now,
  };
  return putRecord(record);
}

/** Copy a shared rig into the local library under a new id. The link is unchanged. */
export async function saveCopiedRig(rig: SavedRigRecord["rig"]): Promise<SavedRigRecord> {
  const now = new Date().toISOString();
  const name = displayName(rig.name ?? "");
  const record: SavedRigRecord = {
    id: crypto.randomUUID(),
    name,
    rig: {
      ...rig,
      name,
      createdAt: now,
      updatedAt: now,
      shot: rig.shot.map((item) => ({ ...item })),
    },
    updatedAt: now,
  };
  return putRecord(record);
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
