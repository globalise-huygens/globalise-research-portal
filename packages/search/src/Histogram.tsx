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

/**
 * The number of results per period as bars, above the slider of the date filter. The bars of the
 * periods inside the selected years (`curMinMax`) are lit.
 */
export default function Histogram({ terms, curMinMax }: { terms: Term[], curMinMax: [number, number] }) {
  const dataYears = terms.map((item) => item.start);
  const dataAmounts = terms.map((item) => item.count);

  const x = scaleBand(dataYears, [0, width]).paddingInner(0.05);
  const y = scaleLinear(extent(dataAmounts) as [number, number], [height - marginBottom, marginTop]);

  return (
    <svg className={classes.histogram} viewBox={`0 0 ${width} ${height}`}>
      {terms.map((term) =>
        <Term key={`${term.start}-${term.count}`} term={term} x={x} y={y} curMinMax={curMinMax}/>)}
    </svg>
  );
}

function Term({ term, x, y, curMinMax }: {
  term: Term,
  x: ScaleBand<number>,
  y: ScaleLinear<number, number>,
  curMinMax: [number, number],
}) {
  const start = x(term.start)!;
  const end = y(term.count);
  const isActive = term.start <= curMinMax[1] && term.end >= curMinMax[0];
  const results = `${toNumberText(term.count)} ${term.count === 1 ? 'result' : 'results'}`;

  return (
    <TooltipTrigger delay={0} closeDelay={0}>
      <Focusable>
        {/* Named for a screen reader by what its tooltip says */}
        <g className={cn(classes.barchartBar, isActive && classes.active)} role="button"
          aria-label={`${term.start}–${term.end}: ${results}`}>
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

      <Tooltip className={classes.tooltip} offset={50 - end}>
        <div className={classes.years}>{term.start} - {term.end}</div>
        {results}
      </Tooltip>
    </TooltipTrigger>
  );
}
