import { type CSSProperties, type KeyboardEvent, type Ref, useEffect, useRef, useState } from 'react';
import { Button, Group, Toolbar } from 'react-aria-components';
import { IconInfo } from '@globalise/design';
import { toContentHref } from '@globalise/router';
import type { QueryEdit } from '@knaw-huc/searchfield';
import { getPillColor } from '../fields/pillPresentation';
import { findInNextLine } from './lines';
import { getMenu, type MenuItem } from './menu';
import classes from './QueryBuilder.module.css';

const menu = getMenu();

// The page that explains how to search (glob-portal-infomodel#124)
const guideHref = toContentHref('searching');

// How long the pointer is on an item before the line under the menu is about it, so that the line
// stays as it is while the pointer crosses other items on its way to the example
const hoverDelay = 120;

/**
 * The + menu of the search bar (glob-portal-infomodel#122, section 2.2): everything one can
 * search with, as the prototype has it (`globalise-search-prototype/unified/proposal3`). An item
 * writes itself in the bar; the line under the items says what the item under the pointer or
 * with the focus does, with an example to search for.
 */
export default function QueryBuilder({ id, ref, autoFocus = false, onEdit, onRun, onClose }: {
  id: string;
  ref?: Ref<HTMLElement>;
  // Whether the first item gets the focus when the menu opens: when it was opened with the keyboard
  autoFocus?: boolean;
  onEdit: (edit: QueryEdit) => void;
  // Searches for an example
  onRun: (example: string) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<MenuItem>();
  const itemsRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number>(undefined);

  const getItems = () => [...itemsRef.current?.querySelectorAll('button') ?? []];

  useEffect(() => {
    if (autoFocus) {
      getItems()[0]?.focus();
    }
    return () => window.clearTimeout(hoverTimer.current);
  }, [autoFocus]);

  // At once for the focus and a click, which also go before a pointer that is still on another item
  function show(item: MenuItem) {
    window.clearTimeout(hoverTimer.current);
    setShown(item);
  }

  function showAfterDelay(item: MenuItem) {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setShown(item), hoverDelay);
  }

  function choose(item: MenuItem) {
    show(item);
    if (!item.unavailable) {
      onEdit(item.edit);
    }
  }

  // ← and → are those of the toolbar; ↑ and ↓ go to the line above and below
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onClose();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = getItems();
      const from = items.indexOf(document.activeElement as HTMLButtonElement);
      const boxes = items.map((item) => item.getBoundingClientRect());
      const next = from < 0 ? undefined : findInNextLine(boxes, from, event.key === 'ArrowDown' ? 'down' : 'up');
      if (next !== undefined) {
        items[next].focus();
        event.preventDefault();
      }
    }
  }

  return (
    <section id={id} ref={ref} className={classes.queryBuilder} aria-label="Query builder"
      data-test="query-builder" onKeyDown={onKeyDown}>
      <p className={classes.intro}>
        <strong>Words</strong> search the text of the documents. A <strong>field</strong> such
        as <code>place:</code> searches what is tagged in it. A <strong>suggestion</strong> that you pick is one record,
        in all its spellings. Select a part of your query to put an operator around it.{' '}
        <a className={classes.guide} href={guideHref} target="_blank" rel="noreferrer">
          <IconInfo aria-hidden="true"/>
          Search guide
        </a>
      </p>

      <Toolbar ref={itemsRef} className={classes.rows} aria-label="What to search with">
        {menu.map((row) => (
          <Group key={row.label} className={classes.row} aria-label={row.label}>
            <span className={classes.rowLabel} aria-hidden="true">{row.label}</span>
            <span className={classes.items}>
              {row.items.map((item) => (
                <Button key={item.label} className={classes.item}
                  style={{ '--item-color': item.field && getPillColor(item.field) } as CSSProperties}
                  aria-disabled={item.unavailable ? true : undefined}
                  data-shown={item === shown || undefined}
                  onPress={() => choose(item)} onFocus={() => show(item)}
                  onHoverStart={() => showAfterDelay(item)} onHoverEnd={() => window.clearTimeout(hoverTimer.current)}>
                  {item.label}
                </Button>
              ))}
            </span>
          </Group>
        ))}
      </Toolbar>

      <div className={classes.detail} data-test="query-builder-detail">
        <p aria-live="polite">
          {shown ? (
            <>
              <code>{shown.label}</code> {shown.explanation}
              {shown.unavailable && <> <em>{shown.unavailable}</em></>}
            </>
          ) : 'Point at an item to see what it does, and click it to add it to your query.'}
        </p>
        {shown?.example && !shown.unavailable && (
          <Button className={classes.example} onPress={() => onRun(shown.example!)}>
            Try <code>{shown.example}</code>
          </Button>
        )}
      </div>
    </section>
  );
}
