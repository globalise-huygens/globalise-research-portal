import { CSSProperties, useEffect, useMemo, useState, useDeferredValue } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { Checkbox, ExpandCollapseIcon } from '@globalise/design';
import {
  Hierarchy,
  useHierarchy,
  useFilterFacet,
  useFilterFacetSelection,
  useUpdateFacetValueLabels,
} from '@knaw-huc/faceted-search-react';
import {
  Tree,
  TreeItem,
  TreeItemContent,
  TreeLoadMoreItem,
  Button,
  Collection,
  Virtualizer,
  ListLayout,
  type Key,
} from 'react-aria-components';
import hierarchyFacetItemsQueryOptions, { hierarchyFacetItemsQueryKey } from './queries/hierarchyFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import Facet from './Facet';
import classes from './HierarchyFacet.module.css';

import type { HierarchyFacetItem } from './elasticsearch/hierarchyFacetItems.server';
import { useActiveIndex } from './utils/useActiveIndex';

function mapLabels(results: HierarchyFacetItem[]) {
  return results.reduce<Record<string, string>>((acc, result) => {
    if (result.label) {
      acc[result.id] = result.label;
    }
    if (result.children) {
      Object.assign(acc, mapLabels(result.children));
    }
    return acc;
  }, {});
}

export default function HierarchyFacet({ facetKey }: { facetKey: string }) {
  const activeIndex = useActiveIndex();
  const { label } = useFilterFacet(facetKey);
  const isFetching = useIsFetching({ queryKey: hierarchyFacetItemsQueryKey(activeIndex, facetKey) }) > 0;

  return (
    <Facet label={label} isPending={isFetching}>
      <HierarchyFacetItems facetKey={facetKey}/>
    </Facet>
  );
}

function HierarchyFacetItems({ facetKey }: { facetKey: string }) {
  // The spelling variants of the query are part of the search. While they load, the tree of the
  // search before stays, as it does while the new values load
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <HierarchyFacetTree facetKey={facetKey} searchState={searchState}/> : null;
}

function HierarchyFacetTree({ facetKey, searchState }: { facetKey: string; searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  const { selected, onSelect } = useFilterFacetSelection(facetKey);
  const updateFacetValueLabels = useUpdateFacetValueLabels(facetKey);
  const { data: items } = useSuspenseQuery(hierarchyFacetItemsQueryOptions(activeIndex, facetKey, useDeferredValue(searchState)));
  const [expandedKeys, setExpandedKeys] = useState<Set<Key>>(new Set());

  useEffect(() => updateFacetValueLabels(mapLabels(items)), [updateFacetValueLabels, items]);

  return (
    <Hierarchy items={items} selected={selected} setSelected={onSelect}
      getKey={(item) => item.id} getChildren={(item) => item.children}>
      <Virtualizer layout={ListLayout} layoutOptions={{ estimatedRowSize: 24, gap: 8 }}>
        <Tree
          selectionMode="multiple"
          aria-label="Facet items"
          className={classes.tree}
          items={items}
          expandedKeys={expandedKeys}
          onExpandedChange={setExpandedKeys}
          dependencies={[expandedKeys]}
        >
          {(item) => <HierarchyFacetTreeItem
            item={item}
            expandedKeys={expandedKeys}
          />}
        </Tree>
      </Virtualizer>
    </Hierarchy>
  );
}

type HierarchyFacetTreeItemProps = {
  item: HierarchyFacetItem,
  expandedKeys: Set<Key>,
};

function HierarchyFacetTreeItem(
  { item, expandedKeys }: HierarchyFacetTreeItemProps,
) {
  return (
    <TreeItem
      id={item.id}
      textValue={item.label}
      hasChildItems={item.children && item.children.length > 0}
    >
      <TreeItemContent>
        {({ hasChildItems, isExpanded, level }) => <HierarchyFacetTreeItemContent
          item={item}
          level={level}
          hasChildren={hasChildItems}
          isExpanded={isExpanded}
        />}
      </TreeItemContent>

      {item.children && item.children.length > 0 && (expandedKeys.has(item.id)
        ? <Collection items={item.children} dependencies={[expandedKeys]}>
          {(child) => <HierarchyFacetTreeItem
            item={child}
            expandedKeys={expandedKeys}
          />}
        </Collection>
        : <TreeLoadMoreItem/>)}
    </TreeItem>
  );
}

function HierarchyFacetTreeItemContent({ item, level, hasChildren, isExpanded }: {
  item: HierarchyFacetItem,
  level: number,
  hasChildren: boolean,
  isExpanded: boolean,
}) {
  const { toggle, isSelected, isPartial } = useHierarchy();

  const selected = useMemo(() => isSelected(item.id), [item, isSelected]);
  const indeterminate = useMemo(() => isPartial(item.id), [item, isPartial]);

  return (
    <div className={classes.item}
      style={{ '--indent': level > 1 ? `${(level - 1) * 0.5}rem` : 0 } as CSSProperties}>
      <Checkbox slot="selection" className={classes.checkbox} name={item.id}
        indicatorClassName={classes.indicator}
        isSelected={selected} isIndeterminate={indeterminate}
        onChange={() => toggle(item.id)}>
        <ItemContent item={item}/>
      </Checkbox>

      {hasChildren && <Button slot="chevron" className={classes.toggle}>
        <ExpandCollapseIcon isExpanded={isExpanded}/>
      </Button>}
    </div>
  );
}

function ItemContent({ item }: { item: HierarchyFacetItem }) {
  return (
    <span className={classes.inner}>
      <span>{item.label}</span>
      <span aria-label="Amount of results">
        {item.count?.toLocaleString()}
      </span>
    </span>
  );
}
