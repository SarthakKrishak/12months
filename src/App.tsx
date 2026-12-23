import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CloudOff,
  Download,
  Flame,
  ImageDown,
  Loader2,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  Redo2,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Sunrise,
  Target,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { HelpDialog } from './components/HelpDialog';
import { anyLayerOpen, Menu } from './components/Modal';
import { PlanDialog } from './components/PlanDialog';
import { downloadBackup, SettingsDialog } from './components/SettingsDialog';
import { WeekDrawer } from './components/WeekDrawer';
import { BRAND } from './lib/brand';
import { emptyData } from './lib/data';
import { yearOf } from './lib/dates';
import { downloadIcs, downloadYearImage } from './lib/exporters';
import { useStore, type SaveState } from './state/store';
import { UICtx, useToday, type PlanTarget, type UI, type View } from './state/ui';
import { GoalsView } from './views/GoalsView';
import { HabitsView } from './views/HabitsView';
import { ReviewView } from './views/ReviewView';
import { TodayView } from './views/TodayView';
import { Welcome } from './views/Welcome';
import { YearView } from './views/YearView';

const VIEWS: { id: View; label: string; key: string; icon: typeof Flame }[] = [
  { id: 'today', label: 'Today', key: '1', icon: Sunrise },
  { id: 'year', label: 'Year', key: '2', icon: CalendarDays },
  { id: 'habits', label: 'Habits', key: '3', icon: Flame },
  { id: 'goals', label: 'Goals', key: '4', icon: Target },
  { id: 'review', label: 'Review', key: '5', icon: BarChart3 },
];

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function fromHash(today: string) {
  const q = new URLSearchParams(location.hash.slice(1));
  const y = Number(q.get('year'));
  const v = VIEWS.find((x) => x.id === q.get('view'))?.id ?? 'today';
  return { year: y > 1900 && y < 3000 ? y : yearOf(today), view: v };
}

export function App() {
  const store = useStore();
  const { data, update, undo, redo, canUndo, canRedo, toasts, dismissToast, warning, replace, toast } = store;
  const today = useToday();
  const [year, setYearRaw] = useState(() => fromHash(today).year);
  const setYear = useCallback((y: number | ((y: number) => number)) => setYearRaw((cur) => Math.min(2999, Math.max(1901, typeof y === 'function' ? y(cur) : y))), []);
  const [view, setView] = useState<View>(() => fromHash(today).view);
  const [plan, setPlan] = useState<PlanTarget | null>(null);
  const [week, setWeek] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [palette, setPalette] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const hasData = data.plans.length + data.habits.length + data.goals.length > 0;
  const showWelcome = !data.settings.onboarded && !hasData;
  const collapsed = data.settings.navCollapsed;

  useEffect(() => {
    const target = `#view=${view}&year=${year}`;
    if (showWelcome || location.hash === target) return;
    // Each page gets a history entry, so the back button goes to the last page instead of leaving the app.
    const from = new URLSearchParams(location.hash.slice(1)).get('view');
    if (from && from !== view) history.pushState(null, '', target);
    else history.replaceState(null, '', target);
  }, [view, year, showWelcome]);

  useEffect(() => {
    const onPop = () => {
      const h = fromHash(today);
      setYear(h.year);
      setView(h.view);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [today, setYear]);

  useEffect(() => {
    const t = data.settings.theme;
    const light = matchMedia('(prefers-color-scheme: light)');
    const apply = (printing: boolean) => {
      document.documentElement.dataset.theme = printing ? 'light' : t === 'system' ? (light.matches ? 'light' : 'dark') : t;
    };
    const follow = () => apply(false);
    const onPrint = () => apply(true); // paper is white: dark-theme text would not show on it
    follow();
    light.addEventListener('change', follow);
    window.addEventListener('beforeprint', onPrint);
    window.addEventListener('afterprint', follow);
    return () => {
      light.removeEventListener('change', follow);
      window.removeEventListener('beforeprint', onPrint);
      window.removeEventListener('afterprint', follow);
    };
  }, [data.settings.theme]);

  useEffect(() => {
    document.title = showWelcome ? `${BRAND.name} · ${BRAND.tagline}` : `${VIEWS.find((v) => v.id === view)?.label} · ${year} · ${BRAND.name}`;
  }, [view, year, showWelcome]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, showWelcome]);

  const openPlan = useCallback((t: PlanTarget) => setPlan(t), []);
  const openWeek = useCallback((mon: string) => setWeek(mon), []);
  const ui = useMemo<UI>(
    () => ({
      year,
      setYear,
      view,
      setView,
      today,
      openWeek,
      openPlan,
      openSettings: () => setSettings(true),
      openHelp: () => setHelp(true),
      openPalette: () => setPalette(true),
      spotlight,
      setSpotlight,
    }),
    [year, setYear, view, today, openWeek, openPlan, spotlight]
  );

  const defaultDay = yearOf(today) === year ? today : `${year}-01-01`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showWelcome) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (anyLayerOpen()) return;
      if (mod && k === 'z' && !isTyping(e.target)) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && k === 'y' && !isTyping(e.target)) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey || isTyping(e.target)) return;
      const v = VIEWS.find((x) => x.key === e.key);
      if (v) setView(v.id);
      else if (e.key === 'ArrowLeft') setYear((y) => y - 1);
      else if (e.key === 'ArrowRight') setYear((y) => y + 1);
      else if (k === 't') setYear(yearOf(today));
      else if (k === 'n') setPlan({ start: defaultDay, end: defaultDay });
      else if (e.key === '?') setHelp(true);
      else if (e.key === '/') setPalette(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, today, showWelcome, defaultDay, setYear]);

  const backupStale =
    hasData && !data.settings.sample && store.backupFile.kind !== 'on' && Date.now() - store.firstUse > 7 * 864e5 && (!store.lastExport || Date.now() - store.lastExport > 30 * 864e5);
  const themeIcon = data.settings.theme === 'dark' ? <Moon size={17} /> : data.settings.theme === 'light' ? <Sun size={17} /> : <Monitor size={17} />;
  const nextTheme = data.settings.theme === 'system' ? 'light' : data.settings.theme === 'light' ? 'dark' : 'system';

  const exportImage = async () => {
    const dark = data.settings.theme === 'dark' || (data.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    try {
      await downloadYearImage(data, year, { hideTitles: data.settings.hideTitles, theme: dark ? 'dark' : 'light' });
      toast(`Saved ${year} as an image`);
    } catch {
      toast('Could not create the image');
    }
  };

  const yearPill = (
    <div className="year-pill">
      <button className="icon-btn sm" onClick={() => setYear(year - 1)} aria-label="Previous year" title="Previous year (←)">
        <ChevronLeft size={16} />
      </button>
      <button className="year" onClick={() => setYear(yearOf(today))} title="Jump to this year (T)" aria-live="polite">
        {year}
      </button>
      <button className="icon-btn sm" onClick={() => setYear(year + 1)} aria-label="Next year" title="Next year (→)">
        <ChevronRight size={16} />
      </button>
    </div>
  );

  const moreMenu = (placement: 'up' | 'down', phone = false) => (
    <Menu
      label="Export and more"
      placement={placement}
      trigger={(open, toggle) => (
        <button className={`icon-btn ${open ? 'on' : ''}`} onClick={toggle} aria-label="Export and more" aria-expanded={open} aria-haspopup="menu" title="Export and more">
          <MoreHorizontal size={18} />
        </button>
      )}
    >
      {(close) => (
        <>
          {phone && (
            <>
              <button
                onClick={() => {
                  close();
                  setPlan({ start: defaultDay, end: defaultDay });
                }}
              >
                <Plus size={16} /> New plan
              </button>
              <button onClick={undo} disabled={!canUndo}>
                <Undo2 size={16} /> Undo
              </button>
              <button onClick={redo} disabled={!canRedo}>
                <Redo2 size={16} /> Redo
              </button>
              <button
                onClick={() => {
                  close();
                  setHelp(true);
                }}
              >
                <CircleHelp size={16} /> Help
              </button>
              <hr />
            </>
          )}
          <button
            onClick={() => {
              close();
              void exportImage();
            }}
          >
            <ImageDown size={16} /> Save {year} as an image
          </button>
          <button
            onClick={() => {
              close();
              downloadIcs(data, null);
            }}
          >
            <CalendarPlus size={16} /> Export to calendar (.ics)
          </button>
          <button
            onClick={() => {
              close();
              window.print();
            }}
          >
            <Printer size={16} /> Print or save as PDF
          </button>
          <hr />
          <button
            onClick={() => {
              close();
              downloadBackup(data);
              store.markExported();
            }}
          >
            <Download size={16} /> Download backup
          </button>
        </>
      )}
    </Menu>
  );

  if (showWelcome)
    return (
      <UICtx.Provider value={ui}>
        <Welcome today={today} />
        <Toasts toasts={toasts} dismiss={dismissToast} />
      </UICtx.Provider>
    );

  return (
    <UICtx.Provider value={ui}>
      <div className={`shell ${collapsed ? 'nav-collapsed' : ''}`}>
        <aside className="sidenav" aria-label="Main">
          <a className="brand" href="#view=today" onClick={(e) => (e.preventDefault(), setView('today'))}>
            <img className="brand-mark" src="./favicon.svg" alt="" width={30} height={30} />
            <span>{BRAND.name}</span>
          </a>
          {yearPill}
          <nav aria-label="Views" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {VIEWS.map((v) => (
              <button key={v.id} className={`nav-item ${view === v.id ? 'on' : ''}`} aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)} title={collapsed ? v.label : undefined}>
                <v.icon size={18} />
                <span className="label">{v.label}</span>
                <span className="kbd">{v.key}</span>
              </button>
            ))}
          </nav>
          <div className="nav-sep" />
          <button className="nav-item" onClick={() => setPlan({ start: defaultDay, end: defaultDay })} title="New plan (N)">
            <Plus size={18} />
            <span className="label">New plan</span>
            <span className="kbd">N</span>
          </button>
          <button className="nav-item" onClick={() => setPalette(true)} title={`Search (${isMac ? '⌘' : 'Ctrl'} K)`}>
            <Search size={18} />
            <span className="label">Search</span>
            <span className="kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
          </button>

          <div className="nav-foot">
            {backupStale && (
              <button className="save-line warn" onClick={() => setSettings(true)} title="Your data lives only in this browser. Download a backup.">
                <AlertTriangle size={15} /> <span className="label">Back up your year</span>
              </button>
            )}
            <SaveLine save={store.save} />
            <button className="nav-item" onClick={() => setSettings(true)} title="Settings">
              <SettingsIcon size={18} />
              <span className="label">Settings</span>
            </button>
            <button className="nav-item" onClick={() => setHelp(true)} title="Help and shortcuts">
              <CircleHelp size={18} />
              <span className="label">Help</span>
              <span className="kbd">?</span>
            </button>
            <button className="nav-item" onClick={() => update((d) => void (d.settings.navCollapsed = !collapsed))} title={collapsed ? 'Expand' : 'Collapse'}>
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              <span className="label">Collapse</span>
            </button>
          </div>
        </aside>

        <div className="content">
          <header className="mobile-top">
            <span className="brand">
              <img className="brand-mark" src="./favicon.svg" alt="" width={28} height={28} />
            </span>
            {yearPill}
            <button className="icon-btn" onClick={() => setPalette(true)} aria-label="Search">
              <Search size={18} />
            </button>
            <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Settings">
              <SettingsIcon size={18} />
            </button>
            {moreMenu('down', true)}
          </header>

          <div className={`topline ${scrolled ? 'scrolled' : ''}`}>
            <button className="search-btn" onClick={() => setPalette(true)}>
              <Search size={16} /> Search plans, goals, actions…
              <span className="kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
            </button>
            <span className="spacer" />
            <button className="icon-btn" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
              <Undo2 size={17} />
            </button>
            <button className="icon-btn" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
              <Redo2 size={17} />
            </button>
            <button className="icon-btn" onClick={() => update((d) => void (d.settings.theme = nextTheme))} title={`Theme: ${data.settings.theme} (click for ${nextTheme})`} aria-label="Change theme">
              {themeIcon}
            </button>
            {moreMenu('down')}
          </div>

          <main className="main" id="main">
            {data.settings.sample && (
              <div className="banner">
                <Sparkles size={17} />
                <span className="grow">
                  You’re exploring a <b>sample year</b>. Tick habits, drag across days, open weeks. When you’re ready, start your own.
                </span>
                <button
                  className="btn sm primary"
                  onClick={() => {
                    const fresh = emptyData();
                    fresh.settings = { ...data.settings, sample: false, onboarded: true };
                    void replace(fresh, 'starting fresh');
                  }}
                >
                  Start my own year
                </button>
              </div>
            )}
            {warning && (
              <div className="banner warn">
                <AlertTriangle size={17} />
                <span className="grow">{warning}</span>
              </div>
            )}
            {store.save.kind === 'error' && (
              <div className="banner bad">
                <CloudOff size={17} />
                <span className="grow">Saving failed ({store.save.message}). Your changes are still on screen and it keeps retrying. To be safe, download a backup.</span>
                <button className="btn sm" onClick={() => downloadBackup(data)}>
                  Download backup
                </button>
              </div>
            )}
            {view === 'today' && <TodayView />}
            {view === 'year' && <YearView />}
            {view === 'habits' && <HabitsView />}
            {view === 'goals' && <GoalsView />}
            {view === 'review' && <ReviewView />}
          </main>
        </div>

        <nav className="tabbar" aria-label="Views">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'on' : ''} aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)}>
              <v.icon size={20} />
              {v.label}
            </button>
          ))}
        </nav>
      </div>

      {plan && <PlanDialog key={JSON.stringify(plan)} target={plan} onClose={() => setPlan(null)} />}
      {week && !plan && <WeekDrawer key={week} mon={week} onClose={() => setWeek(null)} onMove={setWeek} />}
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <Toasts toasts={toasts} dismiss={dismissToast} />
    </UICtx.Provider>
  );
}

function Toasts({ toasts, dismiss }: { toasts: ReturnType<typeof useStore>['toasts']; dismiss: (id: string) => void }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <Check size={16} className="t-icon" />
          <span>{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function SaveLine({ save }: { save: SaveState }) {
  if (save.kind === 'saving')
    return (
      <span className="save-line">
        <Loader2 size={15} className="spin" /> <span className="label">Saving…</span>
      </span>
    );
  if (save.kind === 'error')
    return (
      <span className="save-line bad">
        <CloudOff size={15} /> <span className="label">Not saved</span>
      </span>
    );
  const partial = save.kind === 'saved' && save.partial;
  return (
    <span className={`save-line ${partial ? 'warn' : ''}`} title={partial ? 'Saved to the fallback store only' : 'Saved in this browser. Nothing leaves your device.'}>
      <Check size={15} /> <span className="label">{partial ? 'Saved (fallback)' : 'Saved on this device'}</span>
    </span>
  );
}
