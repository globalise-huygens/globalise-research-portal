import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { cn, IconArrowUpward, Toggle, ToggleGroup, Tooltip, useIsMobile } from '@globalise/design';
import { tabDefinitions } from './fields/tabs';
import { getSorts, type Sort, sortLabels } from './indices/sorts';
import { getLastPage, hasMoreThanShown, toNumberText, toRangeText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useResultPage } from './utils/useResultPage';
import { ResultsBarSlotContext } from './ResultsBarSlot';
import classes from './ResultsBar.module.css';
import segmentedClasses from './Segmented.module.css';

// An order that goes two ways: the first of the two is the way it starts with, arrow up
type TwoWayOrder = {
  id: string;
  // On the button, and in full
  text: string;
  name: string;
  ways: readonly [up: Sort, down: Sort];
  // What the order is, for the tooltip, where the name does not say it
  about?: string;
};

const byDate: TwoWayOrder = { id: 'date', text: 'Date', name: 'Date', ways: ['oldest', 'newest'] };
const byInventory: TwoWayOrder = {
  id: 'inventory', text: 'Inv. no.', name: 'Inventory number', ways: ['inventory', 'inventory-desc'], about: 'the order of the archive',
};
const twoWayOrders = [byDate, byInventory];

type ResultsBarProps = {
  // How many results are before the ones that are shown
  offset: number;
  shown: number;
  total: number;
};

/**
 * Which of the results a list shows, and the order to pick: by relevance, by date and, for the
 * documents, by inventory number. The last two go two ways, and are one button each. At the end
 * of the row of the tabs, where the tabs have made a place for it; on a phone, where that row is
 * full, above the list.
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
        // Every button sets the order itself: one that goes two ways also when it is the chosen one
        <ToggleGroup size="compact" className={cn(segmentedClasses.segmented, classes.sort)} aria-label="Order of the results"
          data-test="result-sort" selectionMode="single" disallowEmptySelection
          selectedKeys={[twoWayOrders.find(({ ways }) => ways.includes(sort))?.id ?? sort]}>
          <Toggle id="relevance" size="compact" onPress={() => setSort('relevance')}>{sortLabels.relevance}</Toggle>
          {twoWayOrders.filter(({ ways }) => sorts.includes(ways[0])).map((order) => (
            <TwoWayToggle key={order.id} order={order} sort={sort} onSort={setSort}/>
          ))}
        </ToggleGroup>
      )}
    </div>
  );
  return isInRowOfTabs ? createPortal(bar, slot) : bar;
}

/**
 * One button for an order that goes two ways: it turns the order when it is pressed again. The
 * arrow says which way it sorts, or will sort: up for the oldest or the lowest first. Its name
 * and its tooltip say it in words.
 */
function TwoWayToggle({ order, sort, onSort }: { order: TwoWayOrder; sort: Sort; onSort: (sort: Sort) => void }) {
  const { id, text, name, about, ways: [up, down] } = order;
  const isChosen = sort === up || sort === down;
  const way = sort === down ? down : up;
  const otherWay = way === up ? down : up;
  const inWords = (of: Sort) => sortLabels[of].toLowerCase();

  return (
    <Tooltip placement="top" label={isChosen
      ? `${name}, ${inWords(way)}. Press again for ${inWords(otherWay)}.`
      : `By ${name.toLowerCase()}, ${inWords(up)}${about ? `: ${about}` : ''}`}>
      <Toggle id={id} size="compact" aria-label={`${name}, ${inWords(way)}`} data-test={`sort-by-${id}`}
        onPress={() => onSort(isChosen ? otherWay : up)}
        icon={<IconArrowUpward aria-hidden="true" className={cn(classes.way, sort === down && classes.down)}/>}>
        {text}
      </Toggle>
    </Tooltip>
  );
}
