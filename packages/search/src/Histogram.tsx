import { useState } from 'react';
import { extent } from 'd3-array';
import { scaleBand, scaleLinear, type ScaleBand, type ScaleLinear } from 'd3-scale';
import { TooltipTrigger, Tooltip, Focusable } from 'react-aria-components/Tooltip';
import { cn } from '@globalise/design';
import classes from './Histogram.module.css';

import type { Term } from './elasticsearch/periods';
import { toNumberText } from './utils/pages';

const width = 300;
const height = 150;
const marginTop = 16;
const marginBottom = 8;

type HistogramProps = {
  terms: Term[];
  curMinMax: [number, number];
  // Selects the years of a bar: a click on it, or Enter with the focus on it
  onSelect: (from: number, to: number) => void;
};

/**
 * The number of results per period as bars, above the slider of the date filter. The bars of the
 * periods inside the selected years (`curMinMax`) are lit. A bar says its years and its number
 * of results in a tooltip as those of the viewer: under the pointer, and with the focus of the
 * keyboard. A click on a bar selects its years.
 */
export default function Histogram({ terms, curMinMax, onSelect }: HistogramProps) {
  // The first year of the bar whose tooltip is open: one at a time
  const [shown, setShown] = useState<number>();
  // A bar that closes its tooltip leaves that of another bar, which opened in the meantime
  const show = (start: number, isShown: boolean) =>
    setShown((current) => (isShown ? start : current === start ? undefined : current));
  const dataYears = terms.map((item) => item.start);
  const dataAmounts = terms.map((item) => item.count);

  const x = scaleBand(dataYears, [0, width]).paddingInner(0.05);
  const y = scaleLinear(extent(dataAmounts) as [number, number], [height - marginBottom, marginTop]);

  return (
    <svg className={classes.histogram} viewBox={`0 0 ${width} ${height}`} data-test="histogram">
      {terms.map((term) =>
        <Term key={`${term.start}-${term.count}`} term={term} x={x} y={y} curMinMax={curMinMax}
          isShown={shown === term.start} onShow={(isShown) => show(term.start, isShown)}
          onSelect={() => onSelect(term.start, term.end)}/>)}
    </svg>
  );
}

function Term({ term, x, y, curMinMax, isShown, onShow, onSelect }: {
  term: Term,
  x: ScaleBand<number>,
  y: ScaleLinear<number, number>,
  curMinMax: [number, number],
  isShown: boolean,
  onShow: (isShown: boolean) => void,
  onSelect: () => void,
}) {
  const start = x(term.start)!;
  const end = y(term.count);
  const isActive = term.start <= curMinMax[1] && term.end >= curMinMax[0];
  const results = `${toNumberText(term.count)} ${term.count === 1 ? 'result' : 'results'}`;

  return (
    <TooltipTrigger delay={0} closeDelay={0} isOpen={isShown} onOpenChange={onShow}>
      <Focusable>
        {/* Named for a screen reader by what its tooltip says, and by what a press does */}
        <g className={cn(classes.barchartBar, isActive && classes.active)} role="button" tabIndex={0}
          aria-label={`${term.start}–${term.end}: ${results}. Select these years`} data-test="histogram-bar"
          onClick={onSelect}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect();
            }
          }}>
          <rect className={classes.background}
            x={Math.floor(start)} y={marginTop}
            width={Math.ceil(x.bandwidth())} height={height - marginTop - marginBottom}/>

          {/* A period without results has no bar: the lowest bar is that of the lowest count that is there */}
          {term.count > 0 && (
            <rect className={classes.fill}
              x={Math.floor(start)} y={Math.round(end)}
              width={Math.ceil(x.bandwidth())} height={Math.round(height - end)}/>
          )}
        </g>
      </Focusable>

      {/* The tooltip of the design package (`.tooltip`), which the viewer has on its buttons */}
      <Tooltip className={cn('tooltip', classes.tooltip)} placement="top" offset={4} data-test="histogram-tooltip">
        <div className={classes.years}>{term.start}–{term.end}</div>
        <div>{results}</div>
        <div className={classes.action}>Click to select these years</div>
      </Tooltip>
    </TooltipTrigger>
  );
}
