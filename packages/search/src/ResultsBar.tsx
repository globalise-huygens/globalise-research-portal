import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { cn, IconArrowUpward, Toggle, ToggleGroup, Tooltip, useIsMobile } from '@globalise/design';
import { tabDefinitions } from './fields/tabs';
import { getSorts, sortLabels } from './indices/sorts';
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
 * Which of the results a list shows, and the order to pick: by relevance, by date (one button
 * for the oldest and the newest first) and, for the documents, by inventory number. At the end of the row of the tabs,
 * where the tabs have made a place for it; on a phone, where that row is full, above the list.
 */
export default function ResultsBar({ offset, shown, total }: ResultsBarProps) {
  const tab = useActiveIndex();
  const { pageSize, sort, setSort } = useResultPage();
  const sorts = getSorts(tab);
  const { results } = tabDefinitions[tab];

  // The oldest and the newest first are one button, which turns the order when it is pressed again
  const isByDate = sort === 'oldest' || sort === 'newest';
  const otherWay = sort === 'oldest' ? 'newest' : 'oldest';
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
        // Every button sets the order itself: the one for the date also when it is the chosen one
        <ToggleGroup size="compact" className={cn(segmentedClasses.segmented, classes.sort)} aria-label="Order of the results"
          data-test="result-sort" selectionMode="single" disallowEmptySelection selectedKeys={[isByDate ? 'date' : sort]}>
          <Toggle id="relevance" size="compact" onPress={() => setSort('relevance')}>{sortLabels.relevance}</Toggle>

          {sorts.includes('oldest') && (
            <Tooltip placement="top" label={isByDate
              ? `${sortLabels[sort]}. Press again for ${sortLabels[otherWay].toLowerCase()}.`
              : `By date, ${sortLabels.oldest.toLowerCase()}`}>
              {/* One button for both ways: the arrow says which, up for the oldest first */}
              <Toggle id="date" size="compact" aria-label={`Date, ${sortLabels[isByDate ? sort : 'oldest'].toLowerCase()}`}
                data-test="sort-by-date" onPress={() => setSort(isByDate ? otherWay : 'oldest')}
                icon={<IconArrowUpward aria-hidden="true" className={cn(classes.way, sort === 'newest' && classes.down)}/>}>
                Date
              </Toggle>
            </Tooltip>
          )}

          {sorts.includes('inventory') && (
            <Tooltip placement="top" label="Inventory number: the order of the archive">
              <Toggle id="inventory" size="compact" aria-label={sortLabels.inventory} onPress={() => setSort('inventory')}>Inv. no.</Toggle>
            </Tooltip>
          )}
        </ToggleGroup>
      )}
    </div>
  );
  return isInRowOfTabs ? createPortal(bar, slot) : bar;
}
