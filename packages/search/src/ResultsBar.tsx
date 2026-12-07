import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { cn, Toggle, ToggleGroup, useIsMobile } from '@globalise/design';
import { tabDefinitions } from './fields/tabs';
import { getSorts, type Sort, sortLabels } from './indices/sorts';
import { getLastPage, hasMoreThanShown, toNumberText, toRangeText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useResultPage } from './utils/useResultPage';
import { ResultsBarSlotContext } from './ResultsBarSlot';
import classes from './ResultsBar.module.css';
import segmentedClasses from './Segmented.module.css';

type ResultsBarProps = {
  // How many results are before the ones that are shown
  offset: number;
  shown: number;
  total: number;
};

/**
 * Which of the results a list shows, and the order to pick. At the end of the row of the tabs,
 * where the tabs have made a place for it; on a phone, where that row is full, above the list.
 */
export default function ResultsBar({ offset, shown, total }: ResultsBarProps) {
  const tab = useActiveIndex();
  const { pageSize, sort, setSort } = useResultPage();
  const sorts = getSorts(tab);
  const { results } = tabDefinitions[tab];

  const slot = useContext(ResultsBarSlotContext);
  const isInRowOfTabs = !useIsMobile() && slot !== null;

  const bar = (
    <div className={cn(classes.resultsBar, isInRowOfTabs && classes.inRowOfTabs)}>
      <p className={classes.range} data-test="result-range">
        {shown > 0 ? toRangeText(offset, shown, total) : toNumberText(total)} {results}
        {hasMoreThanShown(total) && (
          <span className={classes.note} data-test="result-window">
            {' · '}the first {toNumberText(getLastPage(total, pageSize) * pageSize)} can be paged through
          </span>
        )}
      </p>

      {/* A tab whose results have no dates has one order, so nothing to pick */}
      {sorts.length > 1 && (
        <ToggleGroup size="compact" className={cn(segmentedClasses.segmented, classes.sort)} aria-label="Order of the results" data-test="result-sort"
          selectionMode="single" disallowEmptySelection selectedKeys={[sort]}
          onSelectionChange={([chosen]) => setSort(chosen as Sort)}>
          {sorts.map((known) => <Toggle key={known} id={known} size="compact">{sortLabels[known]}</Toggle>)}
        </ToggleGroup>
      )}
    </div>
  );
  return isInRowOfTabs ? createPortal(bar, slot) : bar;
}
