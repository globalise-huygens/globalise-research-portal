import { Toggle, ToggleGroup } from '@globalise/design';
import { tabDefinitions } from './fields/tabs';
import { getSorts, type Sort, sortLabels } from './indices/sorts';
import { getLastPage, hasMoreThanShown, toNumberText, toRangeText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useResultPage } from './utils/useResultPage';
import classes from './ResultsBar.module.css';

type ResultsBarProps = {
  // How many results are before the ones that are shown
  offset: number;
  shown: number;
  total: number;
};

/** Above a result list: which of the results it shows, and the order to pick */
export default function ResultsBar({ offset, shown, total }: ResultsBarProps) {
  const tab = useActiveIndex();
  const { pageSize, sort, setSort } = useResultPage();
  const sorts = getSorts(tab);
  const { results } = tabDefinitions[tab];

  return (
    <div className={classes.resultsBar}>
      {/* A status: a screen reader says it when a search is done, and on another page */}
      <p className={classes.range} role="status" data-test="result-range">
        {shown > 0 ? toRangeText(offset, shown, total) : toNumberText(total)} {results}
        {hasMoreThanShown(total) && (
          <span className={classes.note} data-test="result-window">
            {' · '}the first {toNumberText(getLastPage(total, pageSize) * pageSize)} can be paged through
          </span>
        )}
      </p>

      {/* A tab whose results have no dates has one order, so nothing to pick */}
      {sorts.length > 1 && (
        <ToggleGroup size="compact" className={classes.sort} aria-label="Order of the results" data-test="result-sort"
          selectionMode="single" disallowEmptySelection selectedKeys={[sort]}
          onSelectionChange={([chosen]) => setSort(chosen as Sort)}>
          {sorts.map((known) => <Toggle key={known} id={known} size="compact">{sortLabels[known]}</Toggle>)}
        </ToggleGroup>
      )}
    </div>
  );
}
