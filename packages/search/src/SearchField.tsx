import { type RefObject, useEffect, useState } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import { useQueryClient } from '@tanstack/react-query';
import {
  IconSearch,
  IconUndo,
  IconRedo,
  IconClose,
  ToolButton,
} from '@globalise/design';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { UpdateState, ThemeConfig, AutocompleteConfig, QueryDiagnostic } from '@knaw-huc/searchfield';
import type { SuggestionRequest, Suggestions } from '@knaw-huc/searchfield';
import { default as SF, SearchFieldRef } from '@knaw-huc/searchfield/react';
import { fieldRegistry } from './fields/fieldRegistry';
import { getPillColor, getPillIcon } from './fields/pillPresentation';
import { getQueryMessages } from './indices/documents/queryMessages';
import { useDebounced } from './utils/useDebounced';
import suggestQueryOptions from './queries/suggestQueryOptions';
import { fromOpenKey, toOpenedSuggestions, toSuggestRequest, toSuggestions } from './suggestions/toSuggestions';
import type { SuggestRequest } from './suggestions/suggestionTypes';
import classes from './SearchField.module.css';

// How long after the last key the page is told what is in the bar
const textDelay = 200;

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
  // What is in the bar, once the typing pauses. The bar tells it whenever this function changes,
  // so it has to stay the same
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
  // The page is not drawn again with every key: it gets the text a moment after the last one,
  // and an emptied bar at once
  const [text, setText] = useState(query ?? '');
  const settledText = useDebounced(text, textDelay, '');
  useEffect(() => onText?.(settledText), [onText, settledText]);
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

  const darkTheme: ThemeConfig = {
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
    setText(source);
    updateHistory({ canUndo, canRedo });
    onProblems?.(diagnostics);
  }

  // Asks the server; a request that is no longer wanted is cancelled
  async function lookUp(request: SuggestRequest, signal: AbortSignal) {
    const options = suggestQueryOptions(request);
    signal.addEventListener('abort', () => void queryClient.cancelQueries({ queryKey: options.queryKey }));
    return queryClient.query(options);
  }

  async function suggest({ typing, open }: SuggestionRequest, signal: AbortSignal): Promise<Suggestions> {
    if (open) {
      const { hierarchy } = await lookUp({ text: '', open: fromOpenKey(open) }, signal);
      return toOpenedSuggestions(hierarchy);
    }
    const request = toSuggestRequest(typing);
    return toSuggestions(typing, request && await lookUp(request, signal));
  }

  const autocomplete: AutocompleteConfig = {
    suggest,
    icon: getPillIcon,
    token: {
      color: (token) => getPillColor(token.type),
      icon: (token) => getPillIcon(token.type),
    },
  };

  return (
    <div id="archive-search" data-test="search-field" className={classes.searchField}>
      <Button className={classes.menuToggle} aria-label="Query builder" data-test="query-builder-toggle"
        aria-expanded={menu.isOpen} aria-controls={menu.id}
        onPress={({ pointerType }) => menu.onToggle(pointerType === 'keyboard' || pointerType === 'virtual')}>
        <span aria-hidden="true">+</span>
      </Button>

      <div className={classes.input}>
        <SF className={classes.inputContainer} ref={editorRef}
          query={query ?? ''} onSearch={(query) => search(query.source)} onUpdate={onUpdate} onEscape={menu.onEscape}
          fields={fieldRegistry} validate={({ query }) => getQueryMessages(query ?? undefined).errors}
          contentAttributes={{ 'aria-label': 'Search the archives', ...(describedBy && { 'aria-describedby': describedBy }) }}
          theme={{ dark: darkTheme }} autocomplete={autocomplete}
          enableHistory enableLuceneQuerySyntax/>
      </div>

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
