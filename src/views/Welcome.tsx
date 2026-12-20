import { ArrowRight, CalendarDays, CalendarPlus, Flame, HardDriveDownload, Lock, Mountain, NotebookPen, Sunrise, WifiOff } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { BRAND } from '../lib/brand';
import { fromBackup } from '../lib/data';
import { monthOf, yearOf } from '../lib/dates';
import { sampleYear } from '../lib/demo';
import { useStore } from '../state/store';
import { YearPreview } from './YearView';

const FEATURES = [
  { icon: CalendarDays, title: 'A wall calendar for the whole year', text: 'Every day of the year in twelve rows, lined up by weekday. Plans are ribbons you drag across days. Birthdays repeat on their own.' },
  { icon: Sunrise, title: 'A calm Today page', text: 'Today’s habits, countdowns to what’s coming, this week’s focus and the goals that matter this quarter, on one page.' },
  { icon: Flame, title: 'Habits with weekly targets', text: 'Gym three times a week, reading every day. Streaks, a year of dots, and perfect weeks when every habit lands.' },
  { icon: Mountain, title: 'Goals with milestones', text: 'Big goals for the year broken into steps, plus a short list for each quarter. Unfinished ones carry over in one click.' },
  { icon: NotebookPen, title: 'A real year-end review', text: 'The year in numbers, a theme and highlight for each month, and the questions worth answering in December.' },
  { icon: CalendarPlus, title: 'Yours to keep and share', text: 'Export to Google or Apple Calendar, save the year as an image, print it, or back it all up to a single file.' },
];

export function Welcome({ today }: { today: string }) {
  const { data, update, replace, toast } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const sample = useMemo(() => sampleYear(today), [today]);
  const year = yearOf(today);
  const q = Math.floor(monthOf(today) / 3);

  const start = () => update((d) => void (d.settings.onboarded = true));
  const trySample = () => replace({ ...sample, settings: { ...sample.settings, theme: data.settings.theme } }, 'sample');

  return (
    <div className="welcome">
      <nav className="welcome-nav">
        <span className="brand">
          <img className="brand-mark" src="./favicon.svg" alt="" width={30} height={30} />
          {BRAND.name}
        </span>
        <button className="btn ghost sm" onClick={() => file.current?.click()}>
          <HardDriveDownload size={15} /> Restore a backup
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const restored = fromBackup(await f.text());
              await replace({ ...restored, settings: { ...restored.settings, onboarded: true, sample: false } }, 'import');
              toast('Backup restored. Welcome back!');
            } catch (err) {
              toast((err as Error).message.includes('JSON') ? 'That file is not valid JSON.' : (err as Error).message);
            }
          }}
        />
      </nav>

      <header className="hero">
        <div className="hero-copy">
          <span className="kicker">
            <Lock size={14} /> No account. No server. Just your year.
          </span>
          <h1>
            Plan the year <em>you actually want</em> to have.
          </h1>
          <p>{BRAND.description}</p>
          <div className="hero-actions">
            <button className="btn primary lg" onClick={start} autoFocus>
              Start planning {year} <ArrowRight size={17} />
            </button>
            <button className="btn lg" onClick={trySample}>
              Explore a sample year
            </button>
          </div>
          <div className="hero-note">
            <span>
              <WifiOff size={14} /> Works offline
            </span>
            <span>
              <HardDriveDownload size={14} /> One-file backups
            </span>
            <span>
              <CalendarPlus size={14} /> Exports to your calendar
            </span>
          </div>
        </div>

        <div className="hero-art" aria-hidden inert>
          <div className="paper">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '2px 6px 12px' }}>
              <span className="display" style={{ fontSize: 26 }}>
                {year} <em style={{ fontWeight: 400, color: 'var(--text-3)' }}>at a glance</em>
              </span>
              <span className="badge sun">Q{q + 1}</span>
            </div>
            <div style={{ overflow: 'hidden', borderRadius: 12, border: '1px solid var(--border)' }}>
              <YearPreview year={year} months={[q * 3, q * 3 + 1, q * 3 + 2]} plans={sample.plans} categories={sample.categories} today={today} reviews={sample.months} />
            </div>
          </div>
          <div className="paper-note">“Book the retro slot before the break.”</div>
        </div>
      </header>

      <section className="features" aria-label="What you get">
        {FEATURES.map((f) => (
          <div className="card feature" key={f.title}>
            <span className="icon-wrap">
              <f.icon size={19} />
            </span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="welcome-foot">
        {BRAND.name} · Everything is stored in your own browser and never sent anywhere. Export it whenever you like.
      </footer>
    </div>
  );
}
