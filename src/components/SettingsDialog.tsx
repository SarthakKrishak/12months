import { Database, Download, FileUp, HardDrive, History, Palette, Plus, RotateCcw, ShieldCheck, Tags, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { emptyData, fromBackup, summarize, toBackup, uid } from '../lib/data';
import { fileBackupSupported, listSnapshots, readSnapshot, storageInfo, takeSnapshot, type SnapshotInfo } from '../lib/storage';
import type { AppData, Settings } from '../lib/types';
import { useStore } from '../state/store';
import { ColorPicker } from '../views/HabitsView';
import { todayIso } from '../lib/dates';
import { IcsImport } from './IcsImport';
import { Confirm, Modal } from './Modal';

type Tab = 'data' | 'look' | 'categories';

export function downloadBackup(data: AppData) {
  const blob = new Blob([toBackup(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `12months-backup-${todayIso()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const fmtBytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('data');
  const tabs: [Tab, string, React.ReactNode][] = [
    ['data', 'Data & backups', <Database size={14} key="d" />],
    ['look', 'Appearance', <Palette size={14} key="l" />],
    ['categories', 'Categories', <Tags size={14} key="c" />],
  ];
  return (
    <Modal title="Settings" onClose={onClose} wide>
      <div className="tabs-line" role="tablist">
        {tabs.map(([k, label, icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {icon}
            {label}
          </button>
        ))}
      </div>
      {tab === 'data' && <DataTab />}
      {tab === 'look' && <LookTab />}
      {tab === 'categories' && <CategoriesTab />}
    </Modal>
  );
}

function DataTab() {
  const s = useStore();
  const { data, replace, toast, backupFile } = s;
  const [info, setInfo] = useState<{ persisted: boolean; usage: number; quota: number } | null>(null);
  const [snaps, setSnaps] = useState<SnapshotInfo[] | null>(null);
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);
  const [restore, setRestore] = useState<SnapshotInfo | null>(null);
  const [reset, setReset] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = () => {
    storageInfo().then(setInfo);
    listSnapshots()
      .then(setSnaps)
      .catch(() => setSnaps([]));
  };
  useEffect(refresh, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPendingImport(fromBackup(await f.text()));
    } catch (e) {
      toast((e as Error).message.includes('JSON') ? 'That file is not valid JSON.' : (e as Error).message);
    }
    if (fileInput.current) fileInput.current.value = '';
  };
  const recent = s.lastExport && Date.now() - s.lastExport < 14 * 864e5;

  return (
    <div className="settings-section">
      <div className="banner">
        <ShieldCheck size={16} />
        <span className="grow">
          <b>Your data lives only in this browser.</b> No account, no server. Every change is saved at once to two stores in the browser, with restore points kept
          automatically. A cleared browser or a lost device would still lose it, so keep a backup file.
        </span>
      </div>

      <div className="settings-block">
        <h3>
          <HardDrive size={15} /> Storage
        </h3>
        <ul className="kv">
          <li>
            <span>Saved data</span>
            <b>{summarize(data)}</b>
          </li>
          <li>
            <span>Protected from browser clean-up</span>
            <b className={info?.persisted ? 'good' : 'warn'}>{info ? (info.persisted ? 'Yes' : 'Not yet') : '…'}</b>
          </li>
          {info && info.quota > 0 && (
            <li>
              <span>Space used</span>
              <b className="tabular">
                {fmtBytes(info.usage)} of {fmtBytes(info.quota)}
              </b>
            </li>
          )}
          <li>
            <span>Last backup download</span>
            <b className={recent ? 'good' : 'warn'}>{s.lastExport ? ago(s.lastExport) : 'Never'}</b>
          </li>
        </ul>
        {info && !info.persisted && <span className="field-hint">Install the app (browser menu → Install) or bookmark it, and the browser will usually grant protected storage.</span>}
      </div>

      <div className="settings-block">
        <h3>
          <Download size={15} /> Backup file
        </h3>
        <span className="field-hint">A single .json file with everything. Keep one somewhere safe, or use it to move to another device.</span>
        <div className="row-actions">
          <button
            className="btn primary"
            onClick={() => {
              downloadBackup(data);
              s.markExported();
            }}
          >
            <Download size={14} /> Download backup
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            <FileUp size={14} /> Restore from a file…
          </button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>

      <IcsImport />

      {fileBackupSupported() && (
        <div className="settings-block">
          <h3>
            <HardDrive size={15} /> Auto-save to a file
          </h3>
          <span className="field-hint">Pick a file, for example in a Dropbox, OneDrive or Google Drive folder. Every change is written to it a moment later.</span>
          {backupFile.kind === 'off' && (
            <div>
              <button className="btn" onClick={s.connectBackupFile}>
                Choose a backup file…
              </button>
            </div>
          )}
          {backupFile.kind === 'on' && (
            <div className="row-actions">
              <span className="badge good">On</span>
              <span className="grow">
                Writing to <b>{backupFile.name}</b>
                {backupFile.lastAt ? <span className="faint"> · last written {ago(backupFile.lastAt)}</span> : ''}
              </span>
              <button className="btn sm" onClick={s.disconnectBackupFile}>
                Stop
              </button>
            </div>
          )}
          {backupFile.kind === 'needs-permission' && (
            <div className="row-actions">
              <span className="grow warn">The browser needs your OK again to write to {backupFile.name}.</span>
              <button className="btn sm primary" onClick={s.reconnectBackupFile}>
                Allow
              </button>
              <button className="btn sm" onClick={s.disconnectBackupFile}>
                Stop
              </button>
            </div>
          )}
          {backupFile.kind === 'error' && (
            <div className="row-actions">
              <span className="grow bad">Backup file problem: {backupFile.message}</span>
              <button className="btn sm" onClick={s.connectBackupFile}>
                Choose again
              </button>
            </div>
          )}
        </div>
      )}

      <div className="settings-block">
        <div className="card-head" style={{ margin: 0 }}>
          <h3>
            <History size={15} /> Restore points
          </h3>
          <button
            className="btn sm"
            onClick={async () => {
              await takeSnapshot(data, 'Manual');
              refresh();
              toast('Restore point saved');
            }}
          >
            <Plus size={13} /> Save one now
          </button>
        </div>
        <span className="field-hint">Saved automatically every few hours while you work, and before any restore or reset. The newest 30 are kept.</span>
        {snaps === null ? (
          <p className="faint">Loading…</p>
        ) : snaps.length === 0 ? (
          <p className="empty">No restore points yet.</p>
        ) : (
          <ul className="snapshots">
            {snaps.map((sn) => (
              <li key={sn.id}>
                <span className="grow">
                  <b>{new Date(sn.at).toLocaleString()}</b> <span className="faint">· {sn.reason}</span>
                  <br />
                  <span className="faint">{sn.summary}</span>
                </span>
                <button className="btn xs" onClick={() => setRestore(sn)}>
                  <RotateCcw size={12} /> Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="settings-block" style={{ borderColor: 'color-mix(in srgb, var(--bad) 30%, transparent)' }}>
        <h3 className="bad">
          <Trash2 size={15} /> Start over
        </h3>
        <span className="field-hint">Erase all plans, habits, goals and notes from this browser. A restore point is saved first.</span>
        <div>
          <button className="btn ghost danger-text" onClick={() => setReset(true)}>
            Erase everything…
          </button>
        </div>
      </div>

      {pendingImport && (
        <Confirm
          title="Restore this backup?"
          body={
            <>
              <p>
                The file holds <b>{summarize(pendingImport)}</b>.
              </p>
              <p>It replaces what is here now ({summarize(data)}). A restore point of your current data is saved first, so you can go back.</p>
            </>
          }
          confirmLabel="Replace with backup"
          onClose={() => setPendingImport(null)}
          onConfirm={async () => {
            await replace({ ...pendingImport, settings: { ...pendingImport.settings, onboarded: true, sample: false } }, 'import');
            refresh();
            toast('Backup restored');
          }}
        />
      )}
      {restore && (
        <Confirm
          title="Go back to this restore point?"
          body={
            <p>
              {new Date(restore.at).toLocaleString()}: {restore.summary}. A restore point of your current data is saved first.
            </p>
          }
          confirmLabel="Restore"
          onClose={() => setRestore(null)}
          onConfirm={async () => {
            const d = await readSnapshot(restore.id);
            if (!d) return toast('That restore point could not be read');
            await replace(d, 'restore');
            refresh();
            toast('Restored');
          }}
        />
      )}
      {reset && (
        <Confirm
          title="Erase everything?"
          danger
          body={<p>All plans, habits, goals and notes are removed from this browser. A restore point is saved first, and you can still undo right after.</p>}
          confirmLabel="Erase everything"
          onClose={() => setReset(false)}
          onConfirm={async () => {
            const fresh = emptyData();
            fresh.settings = { ...data.settings, sample: false, onboarded: true };
            await replace(fresh, 'reset');
            refresh();
          }}
        />
      )}
    </div>
  );
}

function LookTab() {
  const { data, update } = useStore();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((d) => void (d.settings[k] = v));
  return (
    <div className="settings-section">
      <div className="field">
        <span className="field-label">Theme</span>
        <div className="seg">
          {(['system', 'light', 'dark'] as const).map((t) => (
            <button key={t} className={data.settings.theme === t ? 'on' : ''} onClick={() => set('theme', t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={data.settings.hideTitles} onChange={(e) => set('hideTitles', e.target.checked)} />
        Hide plan titles on the board (show categories only), handy for screenshots
      </label>
      <label className="check-row">
        <input type="checkbox" checked={data.settings.navCollapsed} onChange={(e) => set("navCollapsed", e.target.checked)} />
        Collapse the side navigation
      </label>
    </div>
  );
}

function CategoriesTab() {
  const { data, update, toast, undo } = useStore();
  const used = (id: string) => data.plans.filter((p) => p.categoryId === id).length;
  return (
    <div className="settings-section">
      <span className="field-hint">Every plan can have a category. Hide one with the chips above the board.</span>
      <ul className="cat-list">
        {data.categories.map((c) => (
          <li key={c.id} className={`c-${c.color}`}>
            <i className="dot lg" />
            <input
              className="ghost-input"
              value={c.name}
              maxLength={60}
              aria-label="Category name"
              onChange={(e) =>
                update((d) => {
                  const x = d.categories.find((k) => k.id === c.id);
                  if (x) x.name = e.target.value;
                }, `cat-${c.id}`)
              }
            />
            <ColorPicker
              value={c.color}
              onChange={(col) =>
                update((d) => {
                  const x = d.categories.find((k) => k.id === c.id);
                  if (x) x.color = col;
                })
              }
            />
            <span className="spacer" />
            <small className="faint">{used(c.id)} plans</small>
            <button
              className="icon-btn sm"
              title="Delete category (its plans stay, without a category)"
              aria-label={`Delete ${c.name}`}
              onClick={() => {
                update((d) => {
                  d.categories = d.categories.filter((k) => k.id !== c.id);
                  for (const p of d.plans) if (p.categoryId === c.id) p.categoryId = null;
                });
                toast(`Deleted ${c.name}`, { label: 'Undo', run: undo });
              }}
            >
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div>
        <button
          className="btn sm"
          onClick={() =>
            update((d) => {
              d.categories.push({ id: uid(), name: 'New category', color: 'teal', hidden: false });
            })
          }
        >
          <Plus size={14} /> Add category
        </button>
      </div>
    </div>
  );
}
