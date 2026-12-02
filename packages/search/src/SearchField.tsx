import { useEffect, useRef, useState } from 'react';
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
import suggestQueryOptions from './queries/suggestQueryOptions';
import { fromOpenKey, toOpenedSuggestions, toSuggestRequest, toSuggestions } from './suggestions/toSuggestions';
import type { SuggestRequest } from './suggestions/suggestionTypes';
import classes from './SearchField.module.css';

export default function SearchField({
  autoFocus = false,
  isMobile = false,
  problemsId,
  onProblems,
}: {
  autoFocus?: boolean;
  isMobile?: boolean;
  // The element that shows the problems of the query, and what it has to show
  problemsId?: string;
  onProblems?: (problems: QueryDiagnostic[]) => void;
}) {
  const queryClient = useQueryClient();
  const { query, onSearch } = useSearchFacet();
  const searchFieldRef = useRef<SearchFieldRef>(null);
  const [history, updateHistory] = useState({ canUndo: false, canRedo: false });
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
    searchFieldRef.current?.[action]();
  }

  useEffect(() => {
    if (autoFocus) {
      // The editor mounts in its own effect. Focus after mounting and route
      // scroll restoration, without adding a second search implementation.
      const frame = requestAnimationFrame(() => searchFieldRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [autoFocus]);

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

  function onUpdate({ canUndo, canRedo, diagnostics }: UpdateState) {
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
      <div className={classes.input}>
        <SF className={classes.inputContainer} ref={searchFieldRef}
          query={query ?? ''} onSearch={(query) => onSearch(query.source)} onUpdate={onUpdate}
          fields={fieldRegistry} validate={({ query }) => getQueryMessages(query ?? undefined).errors}
          contentAttributes={{ 'aria-label': 'Search the archives', ...(problemsId && { 'aria-describedby': problemsId }) }}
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
