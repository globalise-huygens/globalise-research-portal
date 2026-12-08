import { type RefObject, useEffect, useRef, useState } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import { useQueryClient } from '@tanstack/react-query';
import {
  IconAdd,
  IconSearch,
  IconUndo,
  IconRedo,
  IconClose,
  ToolButton,
} from '@globalise/design';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { UpdateState, ThemeConfig, AutocompleteConfig, QueryDiagnostic } from '@knaw-huc/searchfield';
import type { OpenedEntity, SuggestionRequest, Suggestions } from '@knaw-huc/searchfield';
import { default as SF, SearchFieldRef } from '@knaw-huc/searchfield/react';
import { fieldRegistry } from './fields/fieldRegistry';
import { isValueOfField, toSeparateTerm } from './fields/pillChoices';
import { getPillColor, getPillIcon } from './fields/pillPresentation';
import { getQueryMessages } from './indices/documents/queryMessages';
import PillCard from './PillCard';
import suggestQueryOptions from './queries/suggestQueryOptions';
import { fromOpenKey, toOpenedSuggestions, toSuggestRequest, toSuggestions } from './suggestions/toSuggestions';
import type { SuggestRequest } from './suggestions/suggestionTypes';
import classes from './SearchField.module.css';

// The pill whose card is open: what it is, where it is in the text of the bar, also once the card
// has written something else there, how far it is from the left side of the bar, and whether it
// is the value of a field
type OpenedPill = Pick<OpenedEntity, 'token' | 'from' | 'to'> & { offset: number; isValue: boolean };

export default function SearchField({
  editorRef,
  autoFocus = false,
  isMobile = false,
  describedBy,
  onProblems,
  onText,
  menu,
}: {
  // The editor of the bar, for what writes in it from outside: the + menu
  editorRef: RefObject<SearchFieldRef | null>;
  autoFocus?: boolean;
  isMobile?: boolean;
  // The ids of the elements that say something about the query: its reading, its problems
  describedBy?: string;
  onProblems?: (problems: QueryDiagnostic[]) => void;
  // What is in the bar, with every key. The bar keeps the function that it is first given
  onText?: (text: string) => void;
  // The + menu, which the button at the start of the bar opens and closes. The bar keeps the
  // functions that it is first given, so `onClose` and `onEscape` have to stay the same
  menu: {
    id: string;
    isOpen: boolean;
    // `withKeyboard`: opened without a pointer, so the menu takes the focus
    onToggle: (withKeyboard: boolean) => void;
    // A search closes the menu
    onClose: () => void;
    // Escape in the bar: true when it closed the menu
    onEscape: () => boolean;
  };
}) {
  const queryClient = useQueryClient();
  const { query, onSearch } = useSearchFacet();
  const [history, updateHistory] = useState({ canUndo: false, canRedo: false });
  // The card of a pill closes when the text of the bar changes by anything but the card
  const barRef = useRef<HTMLDivElement>(null);
  const barText = useRef(query ?? '');
  const cardWrites = useRef(false);
  // Whether the bar gets the focus when the card closes
  const cardFocusesBar = useRef(false);
  const [openedPill, setOpenedPill] = useState<OpenedPill | null>(null);
  const actions = [
    { id: 'search', label: 'Search', icon: IconSearch, disabled: false },
    {
      id: 'undo', label: 'Undo search edit', icon: IconUndo,
      disabled: !history.canUndo,
    },
    {
      id: 'redo', label: 'Redo search edit', icon: IconRedo,
      disabled: !history.canRedo,
    },
    { id: 'clear', label: 'Clear search', icon: IconClose, disabled: false },
  ] as const;

  function runAction(action: (typeof actions)[number]['id']) {
    editorRef.current?.[action]();
  }

  useEffect(() => {
    if (autoFocus) {
      // The editor mounts in its own effect. Focus after mounting and route
      // scroll restoration, without adding a second search implementation.
      const frame = requestAnimationFrame(() => editorRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [autoFocus, editorRef]);

  // The bar is a white field, as the fields of the viewer are: the editor has its light theme, with
  // a dark cursor
  const lightTheme: ThemeConfig = {
    fontFamily: 'var(--font-sans)',
    fontFamilyAutocomplete: 'var(--font-sans)',
    entity: { className: classes.pill, style: { borderRadius: 0 } },
    icon: { className: classes.autocompleteIcon },
    implicitOperator: { className: classes.implicitOperator },
    error: { className: classes.error },
    warning: { className: classes.warning },
    highlight: {
      word: classes.word,
      string: classes.phrase,
      wildcard: classes.wildcard,
      operatorKeyword: classes.operator,
      function: classes.operator,
      field: classes.field,
      separator: classes.field,
      modifier: classes.modifier,
      regexp: classes.regexp,
      paren: classes.paren,
      escape: classes.escape,
    },
  };

  function search(source: string) {
    onSearch(source);
    menu.onClose();
  }

  function onUpdate({ source, canUndo, canRedo, diagnostics }: UpdateState) {
    if (source !== barText.current) {
      barText.current = source;
      if (!cardWrites.current) {
        setOpenedPill(null);
      }
    }
    onText?.(source);
    updateHistory({ canUndo, canRedo });
    onProblems?.(diagnostics);
  }

  function openPill({ token, from, to, left }: OpenedEntity) {
    const bar = barRef.current;
    // Opened from the bar, with the keyboard or with the cursor in it
    cardFocusesBar.current = bar?.contains(document.activeElement) ?? false;
    setOpenedPill({
      token, from, to,
      offset: left - (bar?.getBoundingClientRect().left ?? 0),
      isValue: isValueOfField(barText.current.slice(0, from)),
    });
  }

  // What the card writes takes the place of the pill, and after that of what the card wrote there.
  // Then Enter searches it: the bar gets the focus when the card closes
  function writeInsteadOfPill(pill: OpenedPill, text: string, asTerm = false) {
    const query = barText.current;
    const written = asTerm ? toSeparateTerm(text, query.slice(0, pill.from), query.slice(pill.to)) : text;
    cardWrites.current = true;
    editorRef.current?.replace(pill, written);
    cardWrites.current = false;
    cardFocusesBar.current = true;
    setOpenedPill({ ...pill, to: pill.from + written.length });
  }

  // A card that was only looked at leaves the focus where it was: on a phone the bar would bring
  // up the keyboard. The bar gets it once the card is gone: until then nothing else can have it
  function closePillCard() {
    setOpenedPill(null);
    if (cardFocusesBar.current) {
      requestAnimationFrame(() => editorRef.current?.focus());
    }
  }

  // Asks the server; a request that is no longer wanted is cancelled
  async function lookUp(request: SuggestRequest, signal: AbortSignal) {
    const options = suggestQueryOptions(request);
    signal.addEventListener('abort', () => void queryClient.cancelQueries({ queryKey: options.queryKey }));
    return queryClient.query(options);
  }

  async function suggest({ typing, open, more }: SuggestionRequest, signal: AbortSignal): Promise<Suggestions> {
    if (open) {
      const { hierarchy } = await lookUp({ text: '', open: fromOpenKey(open) }, signal);
      return toOpenedSuggestions(hierarchy);
    }
    const request = toSuggestRequest(typing, more);
    return toSuggestions(typing, request && await lookUp(request, signal));
  }

  const autocomplete: AutocompleteConfig = {
    suggest,
    icon: getPillIcon,
    token: {
      color: (token) => getPillColor(token.type),
      icon: (token) => getPillIcon(token.type),
      onOpen: openPill,
    },
  };

  return (
    <div id="archive-search" data-test="search-field" className={classes.searchField} ref={barRef}>
      <Button className={classes.menuToggle} aria-label="Query builder" data-test="query-builder-toggle"
        aria-expanded={menu.isOpen} aria-controls={menu.id}
        onPress={({ pointerType }) => menu.onToggle(pointerType === 'keyboard' || pointerType === 'virtual')}>
        <IconAdd aria-hidden="true"/>
      </Button>

      <div className={classes.input}>
        <SF className={classes.inputContainer} ref={editorRef}
          query={query ?? ''} onSearch={(query) => search(query.source)} onUpdate={onUpdate} onEscape={menu.onEscape}
          fields={fieldRegistry} validate={({ query }) => getQueryMessages(query ?? undefined).errors}
          contentAttributes={{ 'aria-label': 'Search the archives', ...(describedBy && { 'aria-describedby': describedBy }) }}
          theme={{ light: lightTheme }} autocomplete={autocomplete}
          enableHistory enableLuceneQuerySyntax/>
      </div>

      {openedPill && (
        <PillCard token={openedPill.token} isValue={openedPill.isValue} barRef={barRef} offset={openedPill.offset}
          onWrite={(text, asTerm) => writeInsteadOfPill(openedPill, text, asTerm)} onClose={closePillCard}/>
      )}

      {isMobile ? (
        <MenuTrigger>
          <ToolButton size="touch" aria-label="Search actions"
            icon={<IconSearch aria-hidden="true" />}
          />
          <Popover placement="bottom end" className={classes.actionPopover}>
            <Menu className={classes.actionMenu}>
              {actions.map(({ id, label, icon: Icon, disabled }) => (
                <MenuItem key={id} className={classes.actionItem}
                  isDisabled={disabled} onAction={() => runAction(id)}>
                  <Icon aria-hidden="true" />
                  {label}
                </MenuItem>
              ))}
            </Menu>
          </Popover>
        </MenuTrigger>
      ) : (
        <div className={classes.buttons}>
          {actions.map(({ id, label, icon: Icon, disabled }) => (
            <Button key={id} aria-label={label}
              onClick={() => runAction(id)} isDisabled={disabled}>
              <Icon aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
