import { produce, type Draft } from 'immer';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { emptyData, toBackup, uid } from '../lib/data';
import {
  backupPermission,
  forgetBackupFile,
  getBackupFile,
  loadData,
  loadLocalSync,
  pickBackupFile,
  requestPersistence,
  saveData,
  saveLocalSync,
  takeSnapshot,
  writeBackupFile,
  type FileHandle,
} from '../lib/storage';
import type { AppData } from '../lib/types';

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: number; partial: boolean }
  | { kind: 'error'; message: string };

export type BackupFileState =
  | { kind: 'off' }
  | { kind: 'on'; name: string; lastAt: number | null }
  | { kind: 'needs-permission'; name: string }
  | { kind: 'error'; name: string; message: string };

export interface Toast {
  id: string;
  text: string;
  action?: { label: string; run: () => void };
}

interface Store {
  data: AppData;
  update: (recipe: (d: Draft<AppData>) => void, coalesceKey?: string) => void;
  /** Replaces everything (import, restore, reset). A snapshot of the current data is taken first. */
  replace: (next: AppData, reason: string) => Promise<void>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  save: SaveState;
  warning: string | null;
  persisted: boolean;
  backupFile: BackupFileState;
  connectBackupFile: () => Promise<void>;
  reconnectBackupFile: () => Promise<void>;
  disconnectBackupFile: () => Promise<void>;
  lastExport: number | null;
  /** When this browser first opened the app. */
  firstUse: number;
  markExported: () => void;
  toasts: Toast[];
  toast: (text: string, action?: Toast['action']) => void;
  dismissToast: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);
const TAB = uid();
const LAST_EXPORT_KEY = 'year-planner:lastExport';
const FIRST_USE_KEY = 'year-planner:firstUse';

/** localStorage throws in some private windows; these two dates are never worth a crash. */
function readTime(key: string) {
  try {
    return Number(localStorage.getItem(key)) || null;
  } catch {
    return null;
  }
}
function writeTime(key: string, t: number) {
  try {
    localStorage.setItem(key, String(t));
  } catch {
    /* private mode */
  }
}

function readFirstUse() {
  const t = readTime(FIRST_USE_KEY);
  if (t) return t;
  const now = Date.now();
  writeTime(FIRST_USE_KEY, now);
  return now;
}

/** True when only display settings differ: changing the theme is not something to undo. */
const onlySettings = (a: AppData, b: AppData) => (Object.keys(b) as (keyof AppData)[]).every((k) => k === 'settings' || a[k] === b[k]);

/** Undo and redo bring back content, but leave the theme and layout as they are now. */
const keepLook = (d: AppData, now: AppData): AppData => ({ ...d, settings: { ...now.settings, sample: d.settings.sample, onboarded: d.settings.onboarded } });

export function StoreProvider({ children }: { children: ReactNode }) {
  // Draw the year on the first frame from the synchronous mirror; IndexedDB is reconciled right after.
  const [data, setData] = useState<AppData | null>(loadLocalSync);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [warning, setWarning] = useState<string | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [backupFile, setBackupFile] = useState<BackupFileState>({ kind: 'off' });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastExport, setLastExport] = useState<number | null>(() => readTime(LAST_EXPORT_KEY));
  const [firstUse] = useState(readFirstUse);
  const [, bump] = useState(0);

  const dataRef = useRef<AppData | null>(data);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const past = useRef<AppData[]>([]);
  const future = useRef<AppData[]>([]);
  const lastKey = useRef<string | undefined>(undefined);
  const lastTime = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const handle = useRef<FileHandle | null>(null);
  const fileTimer = useRef<number | undefined>(undefined);
  const fileOn = useRef(false);

  /* ---------- Saving ---------- */

  const writeFile = useCallback(async () => {
    const h = handle.current;
    const d = dataRef.current;
    if (!h || !d || !fileOn.current) return;
    try {
      await writeBackupFile(h, toBackup(d));
      setBackupFile({ kind: 'on', name: h.name, lastAt: Date.now() });
    } catch (e) {
      fileOn.current = false;
      setBackupFile({ kind: 'error', name: h.name, message: (e as Error).message || 'Could not write the file' });
    }
  }, []);

  const flush = useCallback(() => {
    chain.current = chain.current.then(async () => {
      if (!dirty.current || !dataRef.current) return;
      dirty.current = false;
      const d = dataRef.current;
      setSave({ kind: 'saving' });
      try {
        const r = await saveData(d);
        setSave({ kind: 'saved', at: Date.now(), partial: !r.db });
        channel.current?.postMessage({ type: 'saved', rev: d.rev, updatedAt: d.updatedAt, tab: TAB });
        if (fileOn.current) {
          window.clearTimeout(fileTimer.current);
          fileTimer.current = window.setTimeout(writeFile, 1500);
        }
      } catch (e) {
        dirty.current = true;
        setSave({ kind: 'error', message: (e as Error).message });
        window.setTimeout(flush, 5000); // keep trying; the data is still in memory
      }
    });
    return chain.current;
  }, [writeFile]);

  const commit = useCallback(
    (next: AppData) => {
      dataRef.current = next;
      setData(next);
      dirty.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 250);
    },
    [flush]
  );

  /* ---------- Loading, other tabs, closing the page ---------- */

  useEffect(() => {
    let alive = true;
    (async () => {
      const r = await loadData();
      if (!alive) return;
      const cur = dataRef.current;
      // Only switch if the database holds something newer than what is already on screen.
      if (!cur || (r.data && r.data.rev > cur.rev)) {
        const d = r.data ?? emptyData();
        dataRef.current = d;
        setData(d);
      }
      if (r.warning) setWarning(r.warning);
      setPersisted(await requestPersistence());
      const h = await getBackupFile();
      if (h && alive) {
        handle.current = h;
        const p = await backupPermission(h);
        fileOn.current = p === 'granted';
        setBackupFile(p === 'granted' ? { kind: 'on', name: h.name, lastAt: null } : { kind: 'needs-permission', name: h.name });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('year-planner');
    channel.current = ch;
    ch.onmessage = async (e: MessageEvent<{ type: string; rev: number; updatedAt: string; tab: string }>) => {
      const cur = dataRef.current;
      if (e.data?.type !== 'saved' || e.data.tab === TAB || !cur) return;
      if (e.data.rev < cur.rev) return;
      const r = await loadData();
      const d = r.data;
      const now = dataRef.current;
      if (!d || !now) return;
      // Another tab saved newer data: adopt it so this tab never writes over it.
      if (d.rev > now.rev || (d.rev === now.rev && d.updatedAt > now.updatedAt)) {
        dataRef.current = d;
        // Undo history here no longer matches the data; keeping it would let undo wipe the other tab's change.
        past.current = [];
        future.current = [];
        lastKey.current = undefined;
        setData(d);
      }
    };
    return () => {
      ch.close();
      channel.current = null;
    };
  }, []);

  useEffect(() => {
    const leaving = () => {
      if (dirty.current && dataRef.current) {
        saveLocalSync(dataRef.current);
        void flush();
      }
    };
    const onVis = () => document.visibilityState === 'hidden' && leaving();
    window.addEventListener('pagehide', leaving);
    window.addEventListener('beforeunload', leaving);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', leaving);
      window.removeEventListener('beforeunload', leaving);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [flush]);

  /* ---------- Changing data ---------- */

  const stamp = (d: AppData, rev: number) =>
    produce(d, (x) => {
      x.rev = rev;
      x.updatedAt = new Date().toISOString();
    });

  /** A toast's Undo reverts the latest change, so it must go once something newer has happened. */
  const dropUndoToasts = useCallback(() => setToasts((t) => (t.some((x) => x.action) ? t.filter((x) => !x.action) : t)), []);

  const update = useCallback<Store['update']>(
    (recipe, key) => {
      const prev = dataRef.current;
      if (!prev) return;
      const changed = produce(prev, recipe);
      if (changed === prev) return;
      if (onlySettings(prev, changed)) {
        commit(stamp(changed, prev.rev + 1));
        return;
      }
      dropUndoToasts();
      const now = Date.now();
      const merge = key && key === lastKey.current && now - lastTime.current < 1500;
      if (!merge) {
        past.current.push(prev);
        if (past.current.length > 200) past.current.shift();
      }
      lastKey.current = key;
      lastTime.current = now;
      future.current = [];
      commit(stamp(changed, prev.rev + 1));
    },
    [commit, dropUndoToasts]
  );

  const undo = useCallback(() => {
    const cur = dataRef.current;
    const prev = past.current.pop();
    if (!cur || !prev) return;
    future.current.push(cur);
    lastKey.current = undefined;
    dropUndoToasts();
    commit(stamp(keepLook(prev, cur), cur.rev + 1));
    bump((n) => n + 1);
  }, [commit, dropUndoToasts]);

  const redo = useCallback(() => {
    const cur = dataRef.current;
    const next = future.current.pop();
    if (!cur || !next) return;
    past.current.push(cur);
    lastKey.current = undefined;
    dropUndoToasts();
    commit(stamp(keepLook(next, cur), cur.rev + 1));
    bump((n) => n + 1);
  }, [commit, dropUndoToasts]);

  const replace = useCallback<Store['replace']>(
    async (next, reason) => {
      const cur = dataRef.current;
      if (cur) {
        try {
          await takeSnapshot(cur, `Before ${reason}`);
        } catch {
          /* still allowed: the user chose this, and undo below can bring it back */
        }
        past.current.push(cur);
      }
      future.current = [];
      lastKey.current = undefined;
      dropUndoToasts();
      commit(stamp(next, (cur?.rev ?? 0) + 1));
      await flush();
    },
    [commit, flush, dropUndoToasts]
  );

  /* ---------- Backup file ---------- */

  const connectBackupFile = useCallback(async () => {
    try {
      const h = await pickBackupFile();
      handle.current = h;
      fileOn.current = true;
      await writeFile();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setBackupFile({ kind: 'error', name: '', message: (e as Error).message });
    }
  }, [writeFile]);

  const reconnectBackupFile = useCallback(async () => {
    const h = handle.current;
    if (!h) return;
    const p = await backupPermission(h, true);
    fileOn.current = p === 'granted';
    if (p === 'granted') await writeFile();
    else setBackupFile({ kind: 'needs-permission', name: h.name });
  }, [writeFile]);

  const disconnectBackupFile = useCallback(async () => {
    fileOn.current = false;
    handle.current = null;
    await forgetBackupFile().catch(() => undefined);
    setBackupFile({ kind: 'off' });
  }, []);

  /* ---------- Toasts ---------- */

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback<Store['toast']>(
    (text, action) => {
      const id = uid();
      setToasts((t) => [...t.slice(-2), { id, text, action }]);
      window.setTimeout(() => dismissToast(id), action ? 6000 : 3000);
    },
    [dismissToast]
  );

  const markExported = useCallback(() => {
    const now = Date.now();
    writeTime(LAST_EXPORT_KEY, now);
    setLastExport(now);
  }, []);

  const value = useMemo<Store | null>(
    () =>
      data && {
        data,
        update,
        replace,
        undo,
        redo,
        canUndo: past.current.length > 0,
        canRedo: future.current.length > 0,
        save,
        warning,
        persisted,
        backupFile,
        connectBackupFile,
        reconnectBackupFile,
        disconnectBackupFile,
        lastExport,
        firstUse,
        markExported,
        toasts,
        toast,
        dismissToast,
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, save, warning, persisted, backupFile, lastExport, toasts]
  );

  // Only on a first visit with nothing stored locally: a blank page in the right colour for a few milliseconds.
  if (!value) return <div className="boot" aria-busy="true" />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
