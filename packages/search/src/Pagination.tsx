import { useId } from 'react';
import { cn, IconLeftFirst, IconRightLast, Toggle, ToggleGroup } from '@globalise/design';
import { BOTTOM_BAR_BUTTON, PrevNextInputBrowser, TooltipIconButton } from '@globalise/manifest/navigation';
import { searchPageSizes, type SearchPageSize } from '@globalise/router';
import classes from './Pagination.module.css';
import segmentedClasses from './Segmented.module.css';

type PaginationProps = {
  page: number;
  lastPage: number;
  pageSize: SearchPageSize;
  onPage: (page: number) => void;
  onPageSize: (pageSize: SearchPageSize) => void;
};

/**
 * Below a result list: the pages of the results, and how many results a page has. The pages are
 * paged through as the scans in the viewer are, with its own browser: to the first page, the one
 * before, "Page 4 of 2298" with the number to type in, the next page and the last.
 */
export default function Pagination({ page, lastPage, pageSize, onPage, onPageSize }: PaginationProps) {
  const sizeLabelId = useId();
  // A page from a url can be beyond the last one: from there every button leads to a page that is there
  const open = (opened: number) => onPage(Math.min(opened, lastPage));

  return (
    <div className={classes.pagination}>
      {lastPage > 1 && (
        <nav aria-label="Pages of results" className={cn('bar-group', classes.pages)} data-test="pages">
          <TooltipIconButton aria-label="First page" tooltip="Go to first page" tooltipPlacement="top"
            isDisabled={page <= 1} className={BOTTOM_BAR_BUTTON} icon={<IconLeftFirst aria-hidden="true"/>}
            onPress={() => open(1)} data-test="first-page"/>
          <PrevNextInputBrowser label="Page" name="page" index={page - 1} total={lastPage}
            onSelect={(index) => open(index + 1)}/>
          <TooltipIconButton aria-label="Last page" tooltip="Go to last page" tooltipPlacement="top"
            isDisabled={page >= lastPage} className={BOTTOM_BAR_BUTTON} icon={<IconRightLast aria-hidden="true"/>}
            onPress={() => open(lastPage)} data-test="last-page"/>
        </nav>
      )}

      <div className={classes.pageSize}>
        <span id={sizeLabelId}>Results per page</span>
        <ToggleGroup size="compact" className={segmentedClasses.segmented} aria-labelledby={sizeLabelId} data-test="page-size"
          selectionMode="single" disallowEmptySelection selectedKeys={[pageSize]}
          onSelectionChange={([chosen]) => onPageSize(chosen as SearchPageSize)}>
          {searchPageSizes.map((size) => <Toggle key={size} id={size} size="compact">{size}</Toggle>)}
        </ToggleGroup>
      </div>
    </div>
  );
}
