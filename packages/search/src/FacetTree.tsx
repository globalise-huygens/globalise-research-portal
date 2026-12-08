import { createContext, CSSProperties, useContext, useMemo, useState } from 'react';
import { Checkbox, ExpandCollapseIcon, IconAdd, Tooltip } from '@globalise/design';
import { useFilterFacetSelection } from '@knaw-huc/faceted-search-react';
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
  type Selection,
} from 'react-aria-components';
import type { FacetItem } from './elasticsearch/facetItems';
import { toNumberText } from './utils/pages';
import { createTreeSelection, type TickState } from './utils/treeSelection';
import { showsWhereItGoes, useAddToSearch } from './utils/useAddToSearch';
import AddToSearchHint from './AddToSearchHint';
import RecordPreview from './RecordPreview';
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
  // Which values are the same value in another place of the tree: those with the same key. They
  // are ticked together. Without it every value is only itself
  toKey?: (id: string) => string;
  // The address of the record of a value, when it has one: the pointer on its name shows its card
  toRecordUri?: ToRecordUri;
};

type ToRecordUri = (item: FacetItem) => string | undefined;

// Whether a value of the tree is ticked, or only some of what is below it
type StateOf = (id: string) => TickState;

const TicksContext = createContext<StateOf>(() => 'empty');

// "Add to search" of a value, when it has one: the term that it writes in the bar, and the click that does
type AddToSearch = (item: FacetItem) => { term: string; add: () => void } | undefined;

const ownPill = (item: FacetItem) => item.pill;
const noRecord: ToRecordUri = () => undefined;

/**
 * The values of a facet with a checkbox, their number of results and "add to search": a tree for
 * values in a hierarchy, a list for the others.
 */
export default function FacetTree({
  label, stateKey, items, shown = items, openAtFirst, toPill = ownPill, toKey, toRecordUri = noRecord,
}: FacetTreeProps) {
  const { selected, onSelect } = useFilterFacetSelection(stateKey);
  // The selection is kept by all values, also those that are not shown
  const selection = useMemo(() => createTreeSelection(items, selected, toKey), [items, selected, toKey]);
  // The ticks are the selection of the tree, so that a row says whether it is ticked and Space on
  // a row ticks it, as a click on its checkbox does. The tree hands back all that is selected:
  // the one row that differs is the one that was pressed. Shift with an arrow onto a row that
  // is not ticked is such a press. A change of more rows at once ("select all") is not a tick
  const tick = (keys: Selection) => {
    const pressed = keys === 'all' ? [] : [...keys, ...selection.ticked].filter((id) => !keys.has(id) || !selection.ticked.has(String(id)));
    if (pressed.length === 1) {
      onSelect(selection.toggle(String(pressed[0])));
    }
  };
  const [expandedKeys, setExpandedKeys] = useState<Set<Key>>(() => new Set(openAtFirst));
  const hasLevels = shown.some((item) => item.children && item.children.length > 0);

  const addToSearch = useAddToSearch(stateKey);
  const addItem: AddToSearch = (item) => {
    const term = toPill(item);
    return term === undefined ? undefined : { term, add: () => addToSearch(term) };
  };

  return (
    <TicksContext value={selection.stateOf}>
      <Virtualizer layout={ListLayout} layoutOptions={{ estimatedRowSize: 24, gap: 8 }}>
        <Tree
          selectionMode="multiple"
          selectedKeys={selection.ticked}
          onSelectionChange={tick}
          // Escape leaves the ticks as they are
          escapeKeyBehavior="none"
          aria-label={`Values of ${label}`}
          className={classes.tree}
          items={shown}
          expandedKeys={expandedKeys}
          onExpandedChange={setExpandedKeys}
          dependencies={[expandedKeys, hasLevels, selection]}
        >
          {(item) => <FacetTreeItem item={item} expandedKeys={expandedKeys} hasLevels={hasLevels} onAdd={addItem}
            toRecordUri={toRecordUri}/>}
        </Tree>
      </Virtualizer>
    </TicksContext>
  );
}

type FacetTreeItemProps = {
  item: FacetItem;
  expandedKeys: Set<Key>;
  // Whether the facet is a tree, which keeps room for the button that opens a level
  hasLevels: boolean;
  onAdd: AddToSearch;
  toRecordUri: ToRecordUri;
};

function FacetTreeItem({ item, expandedKeys, hasLevels, onAdd, toRecordUri }: FacetTreeItemProps) {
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
          recordUri={toRecordUri(item)}
        />}
      </TreeItemContent>

      {item.children && item.children.length > 0 && (expandedKeys.has(item.id)
        ? <Collection items={item.children} dependencies={[expandedKeys]}>
          {(child) => <FacetTreeItem item={child} expandedKeys={expandedKeys} hasLevels={hasLevels} onAdd={onAdd}
            toRecordUri={toRecordUri}/>}
        </Collection>
        : <TreeLoadMoreItem/>)}
    </TreeItem>
  );
}

function FacetTreeItemContent({ item, level, hasLevels, hasChildren, isExpanded, onAdd, recordUri }: {
  item: FacetItem;
  level: number;
  hasLevels: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  onAdd: AddToSearch;
  recordUri?: string;
}) {
  const state = useContext(TicksContext)(item.id);
  const added = onAdd(item);
  const name = (
    <span className={classes.inner}>
      <span className={item.itself ? classes.itself : undefined}>
        {item.label}
        {item.also && <span className={classes.also} data-test="also-named"> {item.also}</span>}
      </span>
      <span aria-label="Amount of results">{toNumberText(item.count)}</span>
    </span>
  );

  return (
    <div className={classes.item} data-levels={hasLevels || undefined} data-pill={added ? true : undefined}
      style={{ '--indent': level > 1 ? `${(level - 1) * 0.5}rem` : 0 } as CSSProperties}>
      {/* Ticked or not by the selection of the tree (the slot); a level with some of what is below it ticked has a dash */}
      <Checkbox slot="selection" className={classes.checkbox} name={item.id}
        indicatorClassName={classes.indicator} isIndeterminate={state === 'partly'}>
        {recordUri
          // The pointer on the name or the number of a value shows the card of its record
          ? <span className={classes.card} data-test="has-card"><RecordPreview uri={recordUri} label={item.label}>{name}</RecordPreview></span>
          : name}
      </Checkbox>

      {/* What the + adds is said when the pointer or the focus is on it: the term itself, as the
          bar will show it. And the search bar, where it goes, lights up */}
      {added && (
        <Tooltip label={<AddToSearchHint term={added.term}/>} placement="top" className={classes.addHint}>
          <Button className={classes.add} aria-label={`Add ${item.label} to the search`} data-test="add-to-search"
            onPress={added.add} {...showsWhereItGoes}>
            <IconAdd aria-hidden="true"/>
          </Button>
        </Tooltip>
      )}

      {hasChildren && <Button slot="chevron" className={classes.toggle}>
        <ExpandCollapseIcon isExpanded={isExpanded}/>
      </Button>}
    </div>
  );
}
