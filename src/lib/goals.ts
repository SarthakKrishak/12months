import type { Goal } from './types';

/** Progress from milestones when there are any, otherwise the slider value. */
export function goalProgress(g: Goal): number {
  if (g.done) return 100;
  if (g.milestones.length) return Math.round((g.milestones.filter((m) => m.done).length / g.milestones.length) * 100);
  return g.progress;
}
