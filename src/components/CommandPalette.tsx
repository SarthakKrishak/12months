import {
  BarChart3,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CircleHelp,
  CornerDownLeft,
  Download,
  Flame,
  Home,
  Palette,
  Plus,
  Search,
  Settings as SettingsIcon,
  Target,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fmtRange, yearOf } from '../lib/dates';
import { downloadIcs } from '../lib/exporters';
import { upcoming } from '../lib/plans';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { useLayer } from './Modal';
import { downloadBackup } from './SettingsDialog';
import './palette.css';

interface Item {
  id: string;
  group: 'Actions' | 'Plans' | 'Goals' | 'Habits';
  label: string;
  hint?: string;
  icon: LucideIcon;
  color?: string;
  keywords?: string;
  run: () => void;
}

const GROUPS: Item['group'][] = ['Actions', 'Plans', 'Goals', 'Habits'];

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { data, update, markExported } = useStore();
  const ui = useUI();
  const { today } = ui;
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  useLayer(panel, onClose);

  const catColor = useMemo(() => new Map(data.categories.map((c) => [c.id, c.color])), [data.categories]);

  const actions: Item[] = useMemo(() => {
    const nextTheme = data.settings.theme === 'system' ? 'light' : data.settings.theme === 'light' ? 'dark' : 'system';
    return [
      { id: 'a-today', group: 'Actions', label: 'Go to Today', icon: Home, keywords: 'home dashboard', run: () => ui.setView('today') },
      { id: 'a-year', group: 'Actions', label: 'Go to Year', icon: CalendarRange, keywords: 'calendar board wall', run: () => ui.setView('year') },
      { id: 'a-habits', group: 'Actions', label: 'Go to Habits', icon: Flame, keywords: 'streak', run: () => ui.setView('habits') },
      { id: 'a-goals', group: 'Actions', label: 'Go to Goals', icon: Target, keywords: 'quarter okr', run: () => ui.setView('goals') },
      { id: 'a-review', group: 'Actions', label: 'Go to Review', icon: BarChart3, keywords: 'retro reflection year end', run: () => ui.setView('review') },
      { id: 'a-new', group: 'Actions', label: 'New plan', icon: Plus, keywords: 'add create event', run: () => ui.openPlan({ start: today, end: today }) },
      { id: 'a-thisyear', group: 'Actions', label: 'Jump to this year', hint: String(yearOf(today)), icon: Undo2, keywords: 'today current', run: () => ui.setYear(yearOf(today)) },
      {
        id: 'a-theme',
        group: 'Actions',
        label: 'Toggle theme',
        hint: `Switch to ${nextTheme}`,
        icon: Palette,
        keywords: 'dark light mode appearance',
        run: () => update((d) => void (d.settings.theme = nextTheme)),
      },
      {
        id: 'a-backup',
        group: 'Actions',
        label: 'Download backup',
        icon: Download,
        keywords: 'export json save',
        run: () => {
          downloadBackup(data);
          markExported();
        },
      },
      { id: 'a-ics', group: 'Actions', label: 'Export calendar (.ics)', icon: CalendarPlus, keywords: 'google apple outlook ical', run: () => downloadIcs(data, null) },
      { id: 'a-settings', group: 'Actions', label: 'Settings', icon: SettingsIcon, keywords: 'preferences data categories', run: () => ui.openSettings() },
      { id: 'a-help', group: 'Actions', label: 'Help & shortcuts', icon: CircleHelp, keywords: 'keyboard how', run: () => ui.openHelp() },
    ];
  }, [data, ui, today, update, markExported]);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (...parts: (string | undefined)[]) => parts.some((p) => p?.toLowerCase().includes(q));
    if (!q) {
      const next = upcoming(data.plans, today, 365)
        .slice(0, 5)
        .map<Item>((p) => ({
          id: `p-${p.id}-${p.start}`,
          group: 'Plans',
          label: p.title,
          hint: fmtRange(p.start, p.end),
          icon: CalendarDays,
          color: (p.categoryId && catColor.get(p.categoryId)) || 'slate',
          run: () => {
            ui.setYear(yearOf(p.start));
            ui.openPlan({ id: p.id });
          },
        }));
      return [...actions, ...next];
    }
    const acts = actions.filter((a) => match(a.label, a.keywords, a.hint));
    const plans = [...data.plans]
      .filter((p) => match(p.title, p.notes))
      .sort((a, b) => b.start.localeCompare(a.start))
      .slice(0, 8)
      .map<Item>((p) => ({
        id: `p-${p.id}`,
        group: 'Plans',
        label: p.title || 'Untitled plan',
        hint: `${fmtRange(p.start, p.end)}${p.repeat === 'yearly' ? ' · every year' : ''}`,
        icon: CalendarDays,
        color: (p.categoryId && catColor.get(p.categoryId)) || 'slate',
        run: () => {
          ui.setYear(yearOf(p.start));
          ui.openPlan({ id: p.id });
        },
      }));
    const goals = data.goals
      .filter((g) => match(g.text, g.notes))
      .slice(0, 6)
      .map<Item>((g) => ({
        id: `g-${g.id}`,
        group: 'Goals',
        label: g.text || 'Untitled goal',
        hint: `${g.quarter ? `Q${g.quarter}` : 'Year'} ${g.year}${g.done ? ' · done' : ''}`,
        icon: Target,
        run: () => {
          ui.setYear(g.year);
          ui.setView('goals');
        },
      }));
    const habits = data.habits
      .filter((h) => match(h.name))
      .slice(0, 6)
      .map<Item>((h) => ({
        id: `h-${h.id}`,
        group: 'Habits',
        label: h.name,
        hint: h.archivedOn ? 'archived' : h.target === 7 ? 'every day' : `${h.target}× a week`,
        icon: Flame,
        color: h.color,
        run: () => {
          ui.setView('habits');
          ui.setSpotlight(h.id);
        },
      }));
    return [...acts, ...plans, ...goals, ...habits];
  }, [query, actions, data, today, catColor, ui]);

  const sel = Math.min(active, Math.max(0, items.length - 1));

  const run = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const move = (dir: 1 | -1) => {
    if (!items.length) return;
    const next = (sel + dir + items.length) % items.length;
    setActive(next);
    list.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(items[sel]);
    }
  };

  let index = -1;
  return createPortal(
    <div className="overlay palette-overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" ref={panel} onKeyDown={onKey}>
        <div className="palette-search">
          <Search size={17} />
          <input
            autoFocus
            value={query}
            placeholder="Search plans, goals and habits, or type a command…"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[sel] ? `pal-${items[sel].id}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={list} aria-label="Results">
          {items.length === 0 && <p className="palette-empty">Nothing matches “{query}”.</p>}
          {GROUPS.map((g) => {
            const group = items.filter((i) => i.group === g);
            if (!group.length) return null;
            return (
              <div key={g} role="group" aria-label={g}>
                <div className="palette-group">{!query.trim() && g === 'Plans' ? 'Coming up' : g}</div>
                {group.map((item) => {
                  index++;
                  const i = index;
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.id}
                      id={`pal-${item.id}`}
                      data-index={i}
                      role="option"
                      aria-selected={i === sel}
                      className={`palette-item ${i === sel ? 'on' : ''} ${item.color ? `c-${item.color}` : ''}`}
                      onPointerMove={() => i !== sel && setActive(i)}
                      onClick={() => run(item)}
                    >
                      <span className="palette-icon">{item.color ? <i className="dot" /> : <Icon size={16} />}</span>
                      <span className="truncate grow">{item.label}</span>
                      {item.hint && <small>{item.hint}</small>}
                      {i === sel && <CornerDownLeft size={14} className="palette-enter" />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <footer className="palette-foot">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> to move
          </span>
          <span>
            <span className="kbd">↵</span> to open
          </span>
          <span>
            <span className="kbd">esc</span> to close
          </span>
        </footer>
      </div>
    </div>,
    document.body
  );
}
