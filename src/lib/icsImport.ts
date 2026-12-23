/** Calendar import: reads the events of an .ics file (Google, Apple, Outlook, or our own export) as plans. */
import { uid } from './data';
import { addDays, isValidIso, todayIso } from './dates';
import type { Category, ISODate, Plan } from './types';

export interface IcsResult {
  plans: Plan[];
  /** Events that repeat daily, weekly or monthly. A year planner has no place for them. */
  repeating: number;
  /** Cancelled events, and events without a readable date. */
  unreadable: number;
}

const OWN_UID = '@12months.local';
const unescapeText = (s: string) => s.replace(/\\([nN\\;,])/g, (_m, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

interface Prop {
  params: string;
  value: string;
}

function readDate(p: Prop | undefined): { day: ISODate; time: string | null } | null {
  const m = p && /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(p.value.trim());
  if (!m) return null;
  let day = `${m[1]}-${m[2]}-${m[3]}`;
  if (!isValidIso(day)) return null;
  if (m[4] === undefined) return { day, time: null };
  let time = `${m[4]}${m[5]}`;
  if (m[7]) {
    // A UTC time belongs to the day it falls on here.
    const local = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    day = todayIso(local);
    time = `${String(local.getHours()).padStart(2, '0')}${String(local.getMinutes()).padStart(2, '0')}`;
  }
  return { day, time };
}

function readEvent(props: Map<string, Prop>, categories: Category[]): Plan | 'repeating' | 'unreadable' {
  const from = readDate(props.get('DTSTART'));
  if (!from) return 'unreadable';
  const id = props.get('UID')?.value ?? '';
  const own = id.endsWith(OWN_UID) ? id.slice(0, -OWN_UID.length) : '';
  const cancelled = props.get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED';
  if (cancelled && !own) return 'unreadable';

  const rule = props.get('RRULE')?.value.toUpperCase();
  const yearly = !!rule && /FREQ=YEARLY/.test(rule) && !/(COUNT|UNTIL)=/.test(rule) && !/INTERVAL=(?!1(;|$))/.test(rule);
  if (rule && !yearly) return 'repeating';

  let end = from.day;
  const to = readDate(props.get('DTEND'));
  const span = /^P(?:(\d+)W)?(?:(\d+)D)?/.exec(props.get('DURATION')?.value.trim() ?? '');
  // An all-day end, or a timed end at midnight, means "up to but not including" that day.
  if (to) end = to.time === null || to.time === '0000' ? addDays(to.day, -1) : to.day;
  else if (span) end = addDays(from.day, Math.max(1, +(span[1] ?? 0) * 7 + +(span[2] ?? 0)) - 1);
  if (end < from.day) end = from.day;

  const names = unescapeText(props.get('CATEGORIES')?.value ?? '').toLowerCase().split(',').map((x) => x.trim());
  return {
    id: own || uid(),
    title: unescapeText(props.get('SUMMARY')?.value ?? '').trim().slice(0, 200) || 'Untitled plan',
    start: from.day,
    end,
    categoryId: categories.find((c) => names.includes(c.name.toLowerCase()))?.id ?? null,
    notes: unescapeText(props.get('DESCRIPTION')?.value ?? '').slice(0, 20_000),
    outcome: cancelled ? 'missed' : null,
    repeat: yearly ? 'yearly' : 'none',
    createdAt: new Date().toISOString(),
  };
}

export function parseIcs(text: string, categories: Category[]): IcsResult {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('This file is not a calendar (.ics) file.');
  const out: IcsResult = { plans: [], repeating: 0, unreadable: 0 };
  let props: Map<string, Prop> | null = null;
  let nested = 0; // inside an alarm, whose fields are not the event's
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([A-Za-z0-9-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase();
    const value = m[3];
    if (name === 'BEGIN') {
      if (props) nested++;
      else if (value.toUpperCase() === 'VEVENT') props = new Map();
    } else if (name === 'END') {
      if (nested) nested--;
      else if (props) {
        const r = readEvent(props, categories);
        if (r === 'repeating') out.repeating++;
        else if (r === 'unreadable') out.unreadable++;
        else out.plans.push(r);
        props = null;
      }
    } else if (props && !nested && !props.has(name)) props.set(name, { params: m[2], value });
  }
  return out;
}

/** The plans that are not on the board yet, so importing the same file twice adds nothing. */
export function onlyNew(existing: Plan[], incoming: Plan[]): Plan[] {
  const key = (p: Plan) => `${p.title}\n${p.start}\n${p.end}`;
  const ids = new Set(existing.map((p) => p.id));
  const keys = new Set(existing.map(key));
  return incoming.filter((p) => {
    if (ids.has(p.id) || keys.has(key(p))) return false;
    ids.add(p.id);
    keys.add(key(p));
    return true;
  });
}
