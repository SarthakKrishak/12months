/**
 * Local-first storage. Nothing leaves the device.
 *
 * Every save goes to two places:
 *   1. IndexedDB (main copy, large quota, and kept safe from eviction once the browser grants persistent storage)
 *   2. localStorage (mirror, written synchronously so a save survives even a tab closed mid-write)
 * On load, the copy with the highest `rev` wins, so either layer can rescue the other.
 * IndexedDB also keeps rolling snapshots (automatic every few hours, plus one before any import,
 * restore or reset), and an optional backup file on disk can be kept in sync where the browser allows it.
 */
import { normalize, summarize } from './data';
import type { AppData } from './types';

const DB_NAME = 'year-planner';
const KV = 'kv';
const SNAP = 'snapshots';
export const LS_KEY = 'year-planner:data';
const MAX_SNAPSHOTS = 30;
const AUTO_SNAPSHOT_EVERY = 4 * 3600_000;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is not available'));
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      if (!db.objectStoreNames.contains(SNAP)) db.createObjectStore(SNAP, { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Could not open the database'));
    };
  });
  return dbPromise;
}

/** Runs one request and resolves only when its transaction has committed. */
async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode, { durability: 'strict' } as IDBTransactionOptions);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error ?? req.error ?? new Error('Database write failed'));
    t.onabort = () => reject(t.error ?? new Error('Database write was aborted'));
  });
}

const kvGet = <T>(key: string) => run<T | undefined>(KV, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
const kvPut = (key: string, value: unknown) => run(KV, 'readwrite', (s) => s.put(value, key));
const kvDel = (key: string) => run(KV, 'readwrite', (s) => s.delete(key));

function readLocal(): unknown {
  try {
    const s = localStorage.getItem(LS_KEY);
    return s ? JSON.parse(s) : undefined;
  } catch {
    return undefined;
  }
}

const revOf = (v: unknown) => (typeof v === 'object' && v && typeof (v as AppData).rev === 'number' ? (v as AppData).rev : -1);

export async function loadData(): Promise<{ data: AppData | null; warning?: string }> {
  let fromDb: unknown;
  let warning: string | undefined;
  try {
    fromDb = await kvGet<AppData>('data');
  } catch {
    warning = 'This browser blocked its database (private window?). Data is kept in a smaller fallback store. Export a backup often.';
  }
  const fromLocal = readLocal();
  const pick = revOf(fromLocal) > revOf(fromDb) ? fromLocal : fromDb ?? fromLocal;
  return { data: pick === undefined ? null : normalize(pick), warning };
}

export interface SaveResult {
  db: boolean;
  local: boolean;
}

export async function saveData(d: AppData): Promise<SaveResult> {
  const local = saveLocalSync(d);
  let db = true;
  try {
    await kvPut('data', d);
  } catch {
    db = false;
  }
  if (!db && !local) throw new Error('Neither storage layer accepted the save');
  if (db) void autoSnapshot(d);
  return { db, local };
}

/** Synchronous mirror write, safe to call while the page is closing. */
export function saveLocalSync(d: AppData): boolean {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

/* ---------- Snapshots ---------- */

export interface Snapshot {
  id: number;
  at: string;
  reason: string;
  summary: string;
  data: AppData;
}

export type SnapshotInfo = Omit<Snapshot, 'data'>;

let lastAuto = 0;

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const all = await run<Snapshot[]>(SNAP, 'readonly', (s) => s.getAll() as IDBRequest<Snapshot[]>);
  return all.sort((a, b) => b.id - a.id).map(({ data: _data, ...info }) => info);
}

export async function takeSnapshot(d: AppData, reason: string) {
  if (!d.plans.length && !d.habits.length && !d.goals.length && !Object.keys(d.weeks).length) return; // nothing worth keeping
  const id = Date.now();
  await run(SNAP, 'readwrite', (s) => s.put({ id, at: new Date(id).toISOString(), reason, summary: summarize(d), data: d } satisfies Snapshot));
  const keys = await run<IDBValidKey[]>(SNAP, 'readonly', (s) => s.getAllKeys());
  const extra = (keys as number[]).sort((a, b) => a - b).slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS));
  for (const k of extra) await run(SNAP, 'readwrite', (s) => s.delete(k));
}

async function autoSnapshot(d: AppData) {
  try {
    if (!lastAuto) {
      const list = await listSnapshots();
      lastAuto = list.find((s) => s.reason === 'Automatic')?.id ?? 1;
    }
    if (Date.now() - lastAuto < AUTO_SNAPSHOT_EVERY) return;
    lastAuto = Date.now();
    await takeSnapshot(d, 'Automatic');
  } catch {
    /* snapshots are a bonus; never block a save */
  }
}

export async function readSnapshot(id: number): Promise<AppData | null> {
  const s = await run<Snapshot | undefined>(SNAP, 'readonly', (st) => st.get(id) as IDBRequest<Snapshot | undefined>);
  return s ? normalize(s.data) : null;
}

/* ---------- Persistent storage ---------- */

export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

export async function storageInfo() {
  try {
    const persisted = (await navigator.storage?.persisted?.()) ?? false;
    const est = await navigator.storage?.estimate?.();
    return { persisted, usage: est?.usage ?? 0, quota: est?.quota ?? 0 };
  } catch {
    return { persisted: false, usage: 0, quota: 0 };
  }
}

/* ---------- Backup file on disk (Chrome, Edge and other Chromium browsers) ---------- */

type PermState = 'granted' | 'denied' | 'prompt';
interface FileHandle extends FileSystemFileHandle {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermState>;
}
type SavePicker = (o: unknown) => Promise<FileHandle>;

export const fileBackupSupported = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window;

export async function pickBackupFile(): Promise<FileHandle> {
  const picker = (window as unknown as { showSaveFilePicker: SavePicker }).showSaveFilePicker;
  const handle = await picker({
    suggestedName: '12months-backup.json',
    types: [{ description: 'Year Planner backup', accept: { 'application/json': ['.json'] } }],
  });
  await kvPut('backupHandle', handle);
  return handle;
}

export async function getBackupFile(): Promise<FileHandle | null> {
  try {
    return (await kvGet<FileHandle>('backupHandle')) ?? null;
  } catch {
    return null;
  }
}

export async function forgetBackupFile() {
  await kvDel('backupHandle');
}

export async function backupPermission(h: FileHandle, ask = false): Promise<PermState> {
  try {
    const p = await h.queryPermission({ mode: 'readwrite' });
    if (p === 'granted' || !ask) return p;
    return await h.requestPermission({ mode: 'readwrite' });
  } catch {
    return 'denied';
  }
}

export async function writeBackupFile(h: FileHandle, text: string) {
  const w = await h.createWritable();
  await w.write(text);
  await w.close();
}

export type { FileHandle };

/**
 * The fast path for startup: the localStorage mirror can be read synchronously, so the app
 * can draw the user's year on the very first frame. IndexedDB is checked right after.
 */
export function loadLocalSync(): AppData | null {
  const raw = readLocal();
  return raw === undefined ? null : normalize(raw);
}
