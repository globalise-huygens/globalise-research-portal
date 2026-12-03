import { Toggle, ToggleGroup } from '@globalise/design';
import { tabDefinitions } from './fields/tabs';
import { getSorts, type Sort, sortLabels } from './indices/sorts';
import { getLastPage, hasMoreThanShown, toNumberText, toRangeText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useResultPage } from './utils/useResultPage';
import classes from './ResultsBar.module.css';

/** Above a result list: which of the results it shows, and the order to pick */
export default function ResultsBar({ shown, total }: { shown: number; total: number }) {
  const tab = useActiveIndex();
  const { page, pageSize, sort, setSort } = useResultPage();
  const sorts = getSorts(tab);
  const { results } = tabDefinitions[tab];

  return (
    <div className={classes.resultsBar}>
      <p className={classes.range} data-test="result-range">
        {shown > 0 ? toRangeText(page, pageSize, shown, total) : toNumberText(total)} {results}
        {hasMoreThanShown(total) && (
          <span className={classes.note} data-test="result-window">
            {' · '}the first {toNumberText(getLastPage(total, pageSize) * pageSize)} can be paged through; narrow the search to see the others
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
