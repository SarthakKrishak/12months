import { CalendarPlus, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { onlyNew, parseIcs, type IcsResult } from '../lib/icsImport';
import { useStore } from '../state/store';
import { Confirm } from './Modal';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Settings block: bring plans in from Google Calendar, Apple Calendar or Outlook. */
export function IcsImport() {
  const { data, update, toast, undo } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<IcsResult | null>(null);
  const fresh = found ? onlyNew(data.plans, found.plans) : [];
  const known = found ? found.plans.length - fresh.length : 0;

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = parseIcs(await f.text(), data.categories);
      if (onlyNew(data.plans, r.plans).length) setFound(r);
      else toast(r.plans.length ? 'Everything in that calendar is already here' : 'No events to add in that calendar');
    } catch (e) {
      toast((e as Error).message);
    }
    if (input.current) input.current.value = '';
  };

  return (
    <div className="settings-block">
      <h3>
        <CalendarPlus size={15} /> Import a calendar
      </h3>
      <span className="field-hint">Add events from Google Calendar, Apple Calendar or Outlook. Export a calendar there as an .ics file, then choose it here. Your current plans stay.</span>
      <div>
        <button className="btn" onClick={() => input.current?.click()}>
          <FileUp size={14} /> Choose an .ics file…
        </button>
        <input ref={input} type="file" accept=".ics,text/calendar" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {found && (
        <Confirm
          title={`Add ${plural(fresh.length, 'plan')}?`}
          body={
            <>
              <p className="truncate">
                {fresh.slice(0, 3).map((p) => p.title).join(', ')}
                {fresh.length > 3 && ` and ${fresh.length - 3} more`}
              </p>
              {known > 0 && <p>{plural(known, 'event')} already here will be left alone.</p>}
              {found.repeating > 0 && <p>{plural(found.repeating, 'event')} repeating daily, weekly or monthly will be skipped, so they don’t bury your year.</p>}
              {found.unreadable > 0 && <p>{plural(found.unreadable, 'event')} cancelled or without a date will be skipped.</p>}
            </>
          }
          confirmLabel={`Add ${plural(fresh.length, 'plan')}`}
          onClose={() => setFound(null)}
          onConfirm={() => {
            update((d) => void d.plans.push(...fresh));
            toast(`Added ${plural(fresh.length, 'plan')} from your calendar`, { label: 'Undo', run: undo });
          }}
        />
      )}
    </div>
  );
}
