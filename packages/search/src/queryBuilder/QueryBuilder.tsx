import { type CSSProperties, type KeyboardEvent, type Ref, type RefObject, useEffect, useId, useRef, useState } from 'react';
import { Button, Group } from 'react-aria-components';
import { EntityIcon, ExpandCollapseIcon, IconInfo } from '@globalise/design';
import { toContentHref } from '@globalise/router';
import { getTyping, type QueryEdit } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { getPillColor, toEntityType } from '../fields/pillPresentation';
import Hint from '../Hint';
import { findInNextLine } from './lines';
import { getMenu, type MenuItem } from './menu';
import ValueTree from './ValueTree';
import classes from './QueryBuilder.module.css';

const menu = getMenu();

// The page that explains how to search (glob-portal-infomodel#124)
const guideHref = toContentHref('searching');

// How long the pointer is on an item before the line under the menu is about it, so that the line
// stays as it is while the pointer crosses other items on its way to the example
const hoverDelay = 120;

// The second level of the menu: the field whose ways of searching and values are listed, and the
// thing that it belongs to, with its other fields
type SecondLevel = {
  thing?: MenuItem;
  field: MenuItem;
};

/**
 * The + menu of the search bar (glob-portal-infomodel#122, section 2.2): everything one can
 * search with, in groups. An item writes itself in the bar; the line under the groups says what
 * the item under the pointer or with the focus does, with an example to search for.
 *
 * The mentions are listed per thing: a person, a place, an event. A click on a thing writes its
 * field and opens the second level, under the groups: the fields that belong to the thing, the
 * ways to search with a field (a known person, any person, a word in person mentions), and for a
 * field with a hierarchy its values as a tree to pick from. A click on the open thing closes its
 * second level again, and takes its field out of the bar where that has no value yet.
 *
 * The menu folds while the value of a field is typed in the bar (`person:jan`): the groups become
 * one line that says where one is ("Mentions › Person"), and the second level stays, so that the
 * suggestions of the bar, which open under the menu, are not far from what is typed. It unfolds
 * when the value is done, a suggestion that is picked or a value that is taken away, and with
 * "Build a search". Words that are typed leave the menu as it is: its items are for those.
 *
 * What it does started from the prototype (`globalise-search-prototype/unified/proposal3`); how it
 * looks is that of the search page and of the query guide of upstream #281: a panel with a
 * heading per group and the items as code.
 */
export default function QueryBuilder({ id, ref, autoFocus = false, onTypedRef, onEdit: edit, onRun, onClose }: {
  id: string;
  ref?: Ref<HTMLElement>;
  // Whether the first item gets the focus when the menu opens: when it was opened with the keyboard
  autoFocus?: boolean;
  // Where the menu leaves the function that the page calls with the text of the bar when it changes
  onTypedRef?: RefObject<((text: string) => void) | null>;
  onEdit: (edit: QueryEdit) => void;
  // Searches for an example
  onRun: (example: string) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<MenuItem>();
  const [open, setOpen] = useState<SecondLevel>();
  // Folded while the user types the value of a field in the bar: only the line that says where
  // one is, and the second level. It unfolds when the value is done: picked, or taken away
  const [isFolded, setIsFolded] = useState(false);
  // What the menu writes in the bar itself is no typing: it does not fold the menu
  const isWriting = useRef(false);
  const onEdit = (written: QueryEdit) => {
    isWriting.current = true;
    edit(written);
    isWriting.current = false;
  };
  useEffect(() => {
    if (!onTypedRef) {
      return undefined;
    }
    onTypedRef.current = (text) => {
      const isValue = getTyping(text, fieldRegistry)?.kind === 'value';
      const byMenu = isWriting.current;
      setIsFolded((wasFolded) => isValue && (wasFolded || !byMenu));
    };
    return () => {
      onTypedRef.current = null;
    };
  }, [onTypedRef]);
  // The group of the thing or field whose second level is open
  const openRow = open && menu.find(({ items }) => items.includes(open.thing ?? open.field));
  // The items are one stop for Tab: the item that had the focus last, and at first the first
  const [tabStop, setTabStop] = useState(menu[0].items[0]);
  const itemsRef = useRef<HTMLDivElement>(null);
  const secondLevelRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number>(undefined);
  const headingId = useId();
  // The line under the groups is about a field as it is written: for a thing, about its own field
  const about = shown?.fields?.[0] ?? shown ?? open?.field;

  const getButtons = () => [...itemsRef.current?.querySelectorAll('button') ?? []];

  useEffect(() => {
    if (autoFocus) {
      getButtons()[0]?.focus();
    }
    return () => window.clearTimeout(hoverTimer.current);
  }, [autoFocus]);

  // On a phone the menu scrolls, and the second level opens below what is in view. In a block,
  // so that the effect returns nothing: in Chrome scrolling returns a promise, and what an
  // effect returns is taken for its clean-up
  useEffect(() => {
    secondLevelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  // At once for the focus and a click, which also go before a pointer that is still on another item
  function show(item: MenuItem) {
    window.clearTimeout(hoverTimer.current);
    setShown(item);
  }

  function showAfterDelay(item: MenuItem) {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setShown(item), hoverDelay);
  }

  // Whether an item of the groups is the one whose second level is open: a thing, or a field by itself
  const isOpened = (item: MenuItem) => (open?.thing ? item === open.thing : item === open?.field);

  // Writes an item in the bar, and opens the second level for what has one: a thing, or a field
  // with ways to search or values to pick. `thing` is the thing whose second level the item is in
  function choose(item: MenuItem, thing = item.fields && item) {
    show(item);
    if (item.unavailable) {
      return;
    }
    // The thing that is open, chosen again, is given up: its second level closes, and its field
    // goes from the bar where it still waits for a value
    if (open && thing === open.thing && isOpened(item)) {
      if (open.field.field) {
        onEdit({ do: 'unfield', name: open.field.field });
      }
      setOpen(undefined);
      return;
    }
    onEdit(item.edit);
    const field = item.fields?.[0] ?? item;
    setOpen(thing || field.ways || field.hasTree ? { thing, field } : undefined);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    const buttons = getButtons();
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = from < 0 ? undefined : findItem(buttons, from, event.key);
    if (next) {
      next.focus();
      event.preventDefault();
    }
  }

  const toButton = (item: MenuItem, thing?: MenuItem) => (
    <Button key={item.label} className={classes.item}
      aria-disabled={item.unavailable ? true : undefined}
      aria-expanded={item.fields ? item === open?.thing : undefined}
      aria-pressed={!thing && !item.fields && (item.ways || item.hasTree) ? item === open?.field : undefined}
      data-shown={item === shown || undefined}
      data-open={item === open?.thing || (thing !== undefined && item === open?.field) || undefined}
      excludeFromTabOrder={item !== tabStop}
      onPress={() => choose(item, thing)}
      onFocus={() => {
        setTabStop(item);
        show(item);
      }}
      onHoverStart={() => showAfterDelay(item)} onHoverEnd={() => window.clearTimeout(hoverTimer.current)}>
      <FieldIcon field={item.field}/>
      {item.label}
    </Button>
  );

  return (
    <section id={id} ref={ref} className={classes.queryBuilder} aria-labelledby={headingId}
      data-test="query-builder" onKeyDown={onKeyDown}>
      <header className={isFolded ? classes.folded : undefined}>
        {isFolded ? (
          <>
            <h2 id={headingId}>
              <Button className={classes.unfold} aria-expanded={false} onPress={() => setIsFolded(false)} data-test="query-builder-unfold">
                <ExpandCollapseIcon isExpanded={false}/>
                Build a search
              </Button>
            </h2>
            {/* Where one is in the menu: its groups, and the thing that is open in one of them */}
            <p className={classes.trail} data-test="query-builder-trail">
              {menu.map((row, at) => (
                <span key={row.label}>
                  {at > 0 && ' · '}
                  {row === openRow ? <strong>{row.label} › {(open?.thing ?? open?.field)?.label}</strong> : row.label}
                </span>
              ))}
            </p>
          </>
        ) : <h2 id={headingId}>Build a search</h2>}
        <a className={classes.guide} href={guideHref} target="_blank" rel="noreferrer">
          <IconInfo aria-hidden="true"/>
          Search guide
        </a>
      </header>

      <div ref={itemsRef} role="toolbar" className={classes.rows} aria-label="What to search with">
        {!isFolded && menu.map((row, at) => (
          <Group key={row.label} className={classes.row} aria-labelledby={`${headingId}-${at}`}>
            {/* The hint is the tooltip for a pointer, and read after the heading by a screen reader */}
            <div>
              <h3 id={`${headingId}-${at}`}><Hint label={row.hint}>{row.label}</Hint></h3>
              <p className={classes.hint}>{row.hint}</p>
            </div>
            <div className={classes.items}>{row.items.map((item) => toButton(item))}</div>
          </Group>
        ))}

        {open && (
          <div ref={secondLevelRef} className={classes.secondLevel} data-test="query-builder-second-level">
            {open.thing?.fields && open.thing.fields.length > 1 && (
              <Group className={classes.row} aria-label={`The fields of ${open.thing.label.toLowerCase()}`}>
                <div className={classes.label}>{open.thing.label}</div>
                <div className={classes.items}>{open.thing.fields.map((field) => toButton(field, open.thing))}</div>
              </Group>
            )}
            {open.field.ways && (
              <Group className={classes.row} aria-label="Ways to search">
                <div className={classes.label}>Search for</div>
                <div className={classes.items}>
                  {open.field.ways.map((way) => (
                    <Button key={way.code} className={classes.item} excludeFromTabOrder onPress={() => onEdit(way.edit)}>
                      <span className={classes.way}>{way.label}</span>
                      {way.code}
                    </Button>
                  ))}
                </div>
              </Group>
            )}
            {open.field.hasTree && <ValueTree key={open.field.field} field={open.field.field!} onPick={onEdit}/>}
          </div>
        )}
      </div>

      {!isFolded && <div className={classes.detail} data-test="query-builder-detail">
        <p aria-live="polite">
          {about ? (
            <>
              <code>{about.label}</code> {about.explanation}
              {about.unavailable && <> <em>{about.unavailable}</em></>}
            </>
          ) : (
            <>
              <span className={classes.forPointer}>Point at an item to see what it does, and click it to add it to your search.</span>
              <span className={classes.forTouch}>Tap an item to add it to your search; this line then says what it does.</span>
              {' '}A <strong>keyword</strong> is
              searched in all of the text. A <strong>mention</strong> is what is tagged in it: one known person or place,
              any of a kind, or a word inside them.
            </>
          )}
        </p>
        {about?.example && !about.unavailable && (
          <Button className={classes.example} onPress={() => onRun(about.example!)}>
            Try <code>{about.example}</code>
          </Button>
        )}
      </div>}
    </section>
  );
}

// The icon of the pills of a field, in their colour: what a suggestion that is picked for it looks like
function FieldIcon({ field }: { field?: string }) {
  const entityType = field && toEntityType(field);
  return entityType
    ? <span className={classes.icon} style={{ '--item-color': getPillColor(field) } as CSSProperties} aria-hidden="true"><EntityIcon type={entityType}/></span>
    : null;
}

// The item that an arrow key goes to: ← and → the one before and after, ↑ and ↓ the one in the
// line above and below. The rows wrap, so the line of an item is read from where it is on the page
function findItem(items: HTMLElement[], from: number, key: string): HTMLElement | undefined {
  switch (key) {
    case 'ArrowRight':
      return items[from + 1];
    case 'ArrowLeft':
      return items[from - 1];
    case 'ArrowDown':
    case 'ArrowUp': {
      const boxes = items.map((item) => item.getBoundingClientRect());
      const next = findInNextLine(boxes, from, key === 'ArrowDown' ? 'down' : 'up');
      return next === undefined ? undefined : items[next];
    }
    default:
      return undefined;
  }
}
