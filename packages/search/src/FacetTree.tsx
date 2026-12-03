import { CSSProperties, useMemo, useState } from 'react';
import { Checkbox, ExpandCollapseIcon } from '@globalise/design';
import { Hierarchy, useHierarchy, useFilterFacetSelection } from '@knaw-huc/faceted-search-react';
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
import type { FacetItem } from './elasticsearch/facetItems';
import { toNumberText } from './utils/pages';
import { useAddToSearch } from './utils/useAddToSearch';
import classes from './FacetTree.module.css';

type FacetTreeProps = {
  // The label of the facet, which names the tree
  label: string;
  // The key of the facet in the url
  stateKey: string;
  // Every value of the facet that can be ticked, as a tree or as a list
  items: FacetItem[];
  // The values to show, when not all of them: the ones that fit the search field above the facets
  shown?: FacetItem[];
  // The levels that are open at first: for a tree that is narrowed to what was searched. A tree
  // with other levels to open is another tree: give it another `key`
  openAtFirst?: readonly string[];
  // What "add to search" writes for a value, when the value does not come with it
  toPill?: (item: FacetItem) => string | undefined;
};

// "Add to search" of a value, when it has one
type AddToSearch = (item: FacetItem) => (() => void) | undefined;

const ownPill = (item: FacetItem) => item.pill;

/**
 * The values of a facet with a checkbox, their number of results and "add to search": a tree for
 * values in a hierarchy, a list for the others.
 */
export default function FacetTree({ label, stateKey, items, shown = items, openAtFirst, toPill = ownPill }: FacetTreeProps) {
  const { selected, onSelect } = useFilterFacetSelection(stateKey);
  // The tree keeps the selection by the values it has. A selected value that it does not have,
  // because the search has no results for it or the url names it in another way, stays selected
  const known = useMemo(() => toIds(items), [items]);
  const selectKnown = (ticked: Set<string>) => onSelect(new Set([...ticked, ...[...selected].filter((value) => !known.has(value))]));
  const [expandedKeys, setExpandedKeys] = useState<Set<Key>>(() => new Set(openAtFirst));
  const hasLevels = shown.some((item) => item.children && item.children.length > 0);

  const addToSearch = useAddToSearch(stateKey);
  const addItem: AddToSearch = (item) => {
    const pill = toPill(item);
    return pill === undefined ? undefined : () => addToSearch(pill);
  };

  return (
    // The selection is kept by all values, also those that are not shown
    <Hierarchy items={items} selected={selected} setSelected={selectKnown}
      getKey={(item) => item.id} getChildren={(item) => item.children}>
      <Virtualizer layout={ListLayout} layoutOptions={{ estimatedRowSize: 24, gap: 8 }}>
        <Tree
          selectionMode="multiple"
          aria-label={`Values of ${label}`}
          className={classes.tree}
          items={shown}
          expandedKeys={expandedKeys}
          onExpandedChange={setExpandedKeys}
          dependencies={[expandedKeys, hasLevels]}
        >
          {(item) => <FacetTreeItem item={item} expandedKeys={expandedKeys} hasLevels={hasLevels} onAdd={addItem}/>}
        </Tree>
      </Virtualizer>
    </Hierarchy>
  );
}

// The ids of the items of a tree, at every level
function toIds(items: readonly FacetItem[], ids = new Set<string>()): Set<string> {
  items.forEach((item) => {
    ids.add(item.id);
    toIds(item.children ?? [], ids);
  });
  return ids;
}

type FacetTreeItemProps = {
  item: FacetItem;
  expandedKeys: Set<Key>;
  // Whether the facet is a tree, which keeps room for the button that opens a level
  hasLevels: boolean;
  onAdd: AddToSearch;
};

function FacetTreeItem({ item, expandedKeys, hasLevels, onAdd }: FacetTreeItemProps) {
  return (
    <TreeItem
      id={item.id}
      textValue={item.label}
      hasChildItems={item.children && item.children.length > 0}
    >
      <TreeItemContent>
        {({ hasChildItems, isExpanded, level }) => <FacetTreeItemContent
          item={item}
          level={level}
          hasLevels={hasLevels}
          hasChildren={hasChildItems}
          isExpanded={isExpanded}
          onAdd={onAdd}
        />}
      </TreeItemContent>

      {item.children && item.children.length > 0 && (expandedKeys.has(item.id)
        ? <Collection items={item.children} dependencies={[expandedKeys]}>
          {(child) => <FacetTreeItem item={child} expandedKeys={expandedKeys} hasLevels={hasLevels} onAdd={onAdd}/>}
        </Collection>
        : <TreeLoadMoreItem/>)}
    </TreeItem>
  );
}

function FacetTreeItemContent({ item, level, hasLevels, hasChildren, isExpanded, onAdd }: {
  item: FacetItem;
  level: number;
  hasLevels: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  onAdd: AddToSearch;
}) {
  const { toggle, isSelected, isPartial } = useHierarchy();

  const selected = useMemo(() => isSelected(item.id), [item, isSelected]);
  const indeterminate = useMemo(() => isPartial(item.id), [item, isPartial]);
  const add = onAdd(item);

  return (
    <div className={classes.item} data-levels={hasLevels || undefined} data-pill={add ? true : undefined}
      style={{ '--indent': level > 1 ? `${(level - 1) * 0.5}rem` : 0 } as CSSProperties}>
      <Checkbox slot="selection" className={classes.checkbox} name={item.id}
        indicatorClassName={classes.indicator}
        isSelected={selected} isIndeterminate={indeterminate}
        onChange={() => toggle(item.id)}>
        <span className={classes.inner}>
          <span>
            {item.label}
            {item.also && <span className={classes.also} data-test="also-named"> {item.also}</span>}
          </span>
          <span aria-label="Amount of results">{toNumberText(item.count)}</span>
        </span>
      </Checkbox>

      {add && (
        <Button className={classes.add} aria-label={`Add ${item.label} to the search`} data-test="add-to-search"
          onPress={add}>
          <span aria-hidden="true">+</span>
        </Button>
      )}

      {hasChildren && <Button slot="chevron" className={classes.toggle}>
        <ExpandCollapseIcon isExpanded={isExpanded}/>
      </Button>}
    </div>
  );
}
