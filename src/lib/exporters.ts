import { buildIcs } from './ics';
import type { AppData } from './types';
import { renderYearPng } from './yearImage';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads the plans as an .ics file for Google Calendar, Apple Calendar or Outlook. */
export function downloadIcs(data: AppData, year: number | null): void {
  const ics = buildIcs(data.plans, data.categories, { year });
  download(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `12months-${year ?? 'all'}.ics`);
}

/** Draws the year as a wall-calendar PNG and downloads it. */
export async function downloadYearImage(data: AppData, year: number, opts: { hideTitles: boolean; theme: 'light' | 'dark' }): Promise<void> {
  const blob = await renderYearPng(data, year, opts);
  download(blob, `12months-${year}.png`);
}
