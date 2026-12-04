import { useId } from 'react';
import { Toggle, ToggleGroup, ToolButton } from '@globalise/design';
import { searchPageSizes, type SearchPageSize } from '@globalise/router';
import { toNumberText, toShownPages } from './utils/pages';
import classes from './Pagination.module.css';

type PaginationProps = {
  page: number;
  lastPage: number;
  pageSize: SearchPageSize;
  onPage: (page: number) => void;
  onPageSize: (pageSize: SearchPageSize) => void;
};

/** Below a result list: the pages of the results, and how many results a page has */
export default function Pagination({ page, lastPage, pageSize, onPage, onPageSize }: PaginationProps) {
  const sizeLabelId = useId();
  return (
    <div className={classes.pagination}>
      {lastPage > 1 && (
        <nav aria-label="Pages of results" className={classes.pages} data-test="pages">
          <ToolButton size="compact" isDisabled={page <= 1} onPress={() => onPage(Math.min(page - 1, lastPage))}
            data-test="previous-page">
            ‹ Previous
          </ToolButton>

          {/* The first and the last page, and those around the open one; a gap for the others */}
          {toShownPages(page, lastPage).map((shown, at) => (shown === null
            ? <span key={`gap-${at}`} className={classes.gap} aria-hidden="true">…</span>
            : (
              <ToolButton key={shown} size="compact" isActive={shown === page} onPress={() => onPage(shown)}
                aria-label={`Page ${shown}`} aria-current={shown === page ? 'page' : undefined}>
                {toNumberText(shown)}
              </ToolButton>
            )))}

          <ToolButton size="compact" isDisabled={page >= lastPage} onPress={() => onPage(page + 1)} data-test="next-page">
            Next ›
          </ToolButton>
        </nav>
      )}

      <div className={classes.pageSize}>
        <span id={sizeLabelId}>Results per page</span>
        <ToggleGroup size="compact" aria-labelledby={sizeLabelId} data-test="page-size"
          selectionMode="single" disallowEmptySelection selectedKeys={[pageSize]}
          onSelectionChange={([chosen]) => onPageSize(chosen as SearchPageSize)}>
          {searchPageSizes.map((size) => <Toggle key={size} id={size} size="compact">{size}</Toggle>)}
        </ToggleGroup>
      </div>
    </div>
  );
}
