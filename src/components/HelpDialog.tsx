import { Flame, HardDriveDownload, MousePointerClick, Sunrise, Target } from 'lucide-react';
import { Modal } from './Modal';

const TIPS = [
  { icon: Sunrise, title: 'Start on Today', text: 'Tick today’s habits, see countdowns to what’s coming, set this week’s focus and keep this quarter’s goals in sight.' },
  { icon: MousePointerClick, title: 'Plan on the Year view', text: 'Twelve rows, one per month. Drag across days to add a plan; click a day to open its week. Mark birthdays as “repeats every year”.' },
  { icon: Flame, title: 'Habits have weekly targets', text: 'Gym three times a week, reading every day. Hit every target and the week counts as perfect. Overlay a habit on the year to see your rhythm.' },
  { icon: Target, title: 'Goals with milestones', text: 'Break big goals into milestones and progress fills itself in. Quarter goals carry over in one click.' },
  { icon: HardDriveDownload, title: 'Your data stays with you', text: 'Everything lives in this browser. Download a backup, export to your calendar (.ics), or save the year as an image from the ⋯ menu.' },
];

const KEYS: [string, string][] = [
  ['Search and commands', 'Ctrl K'],
  ['Today / Year / Habits / Goals / Review', '1 – 5'],
  ['New plan', 'N'],
  ['Previous / next year', '← →'],
  ['Jump to this year', 'T'],
  ['Undo / redo', 'Ctrl Z · Ctrl ⇧ Z'],
  ['Help', '?'],
  ['Close a panel', 'Esc'],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How it works" subtitle="Five things to know, plus the keyboard shortcuts." onClose={onClose} wide>
      <div className="help-list">
        {TIPS.map((t) => (
          <div className="help-item" key={t.title}>
            <span className="icon-wrap">
              <t.icon size={16} />
            </span>
            <div>
              <h3>{t.title}</h3>
              <p>{t.text}</p>
            </div>
          </div>
        ))}
        <div>
          <h3 style={{ marginBottom: 10 }}>Keyboard shortcuts</h3>
          <div className="shortcuts">
            {KEYS.map(([label, key]) => (
              <div key={label}>
                <span>{label}</span>
                <span className="kbd">{key}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
