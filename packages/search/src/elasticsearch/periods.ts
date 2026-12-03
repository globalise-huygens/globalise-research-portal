/** A period of years, the first and the last included, with its number of results */
export type Term = {
  start: number;
  end: number;
  count: number;
};

/** The periods of `step` years that the years `from` to `to` are split in: the bars of a histogram */
export function toPeriods({ from, to, step }: { from: number; to: number; step: number }): Omit<Term, 'count'>[] {
  const starts = Array.from({ length: Math.ceil((to - from + 1) / step) }, (_, at) => from + at * step);
  return starts.map((start) => ({ start, end: Math.min(start + step - 1, to) }));
}
