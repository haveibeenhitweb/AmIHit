import { createStore } from './store.ts';
import type { Lattice, Mood } from './story/lattice.ts';

/** The one background, shared by every page. */
export const field = createStore<Lattice | null>(null);
let answer: Mood = 'idle';

/** Shows a mood for a moment, such as in the explainer. With none given, goes back to the visitor's own answer. */
export function showMood(m: Mood = answer): void {
  if (document.documentElement.dataset.mood === m) return;
  document.documentElement.dataset.mood = m;
  field.get()?.mood(m);
}
export function setMood(m: Mood): void { answer = m; showMood(m); }

export async function startField(canvas: HTMLCanvasElement): Promise<void> {
  const { createLattice } = await import('./story/lattice.ts');
  const l = createLattice(canvas);
  if (!l) { canvas.remove(); return; }
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  l.still(mq.matches);
  mq.addEventListener('change', () => l.still(mq.matches));
  if (answer !== 'idle') l.mood(answer);
  field.set(l);
}
