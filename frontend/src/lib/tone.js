/** Picks the tone for a value from a list of [minimum, tone], highest minimum first. */
export const toneFor = (value, steps, otherwise) => steps.find(([min]) => value >= min)?.[1] ?? otherwise;

export const progressTone = (percent) => toneFor(percent, [[70, 'approved'], [35, 'ochre']], 'clay');
/** The fuller a plan is, the more it needs attention. */
export const usageTone = (percent) => toneFor(percent, [[90.01, 'clay'], [70.01, 'ochre']], 'approved');

/** Class of a step in a numbered progress list. */
export function stepClass(index, current) {
  if (index < current) return 'is-done';
  return index === current ? 'is-active' : '';
}
