import {
  acceptCompletion,
  autocompletion,
  closeCompletion,
  completionStatus,
  selectedCompletion,
  startCompletion,
} from '@codemirror/autocomplete';
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { encodeEntityToken } from './entityToken';
import { getTyping, getWordsAfterValue } from './typing';
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { EditorState, Extension } from '@codemirror/state';
import type { QueryField } from './lucene/ast/types';
import type { AutocompleteConfig, Suggestion, Suggestions } from './SearchFieldConfig';
import type { Typing } from './typing';

type SuggestionsConfig = {
  autocomplete: AutocompleteConfig;
  fields?: readonly QueryField[];
  // Runs the search with the query as it is in the bar
  search: () => void;
  iconClassName?: string;
};

type SuggestionCompletion = Completion & { suggestion: Suggestion };

const defaultDebounceMs = 150;

/**
 * The suggestions of the search bar: a list under what is being typed, from `autocomplete.suggest`.
 * A suggestion with something below or above it in a hierarchy can be opened: → or its button
 * shows what is below it, ← what is above it, in place of the list.
 */
export default function createSuggestions({ autocomplete, fields, search, iconClassName }: SuggestionsConfig): Extension {
  // The suggestion that was opened, by its key
  const open = StateEffect.define<string | null>();
  const opened = StateField.define<string | null>({
    create: () => null,
    update(key, transaction) {
      const effect = transaction.effects.find((candidate) => candidate.is(open));
      // Typing on leaves what was opened
      return effect ? effect.value : transaction.docChanged ? null : key;
    },
  });

  const openSuggestion = (view: EditorView, key: string) => {
    view.dispatch({ effects: open.of(key || null) });
    startCompletion(view);
  };

  const source = async (context: CompletionContext): Promise<CompletionResult | null> => {
    const typing = getTyping(context.state.sliceDoc(0, context.pos), fields);
    if (!typing) {
      return null;
    }
    const openedKey = context.state.field(opened);
    // What was opened is asked for at once; what is typed, when the typing stops
    if (!openedKey && !(await pause(autocomplete.debounceMs ?? defaultDebounceMs, context))) {
      return null;
    }
    const controller = new AbortController();
    context.addEventListener('abort', () => controller.abort());

    try {
      for (const attempt of [typing, getWordsAfterValue(typing)]) {
        const suggestions = attempt && await autocomplete.suggest({ typing: attempt, open: openedKey ?? undefined }, controller.signal);
        if (context.aborted) {
          return null;
        }
        if (suggestions && suggestions.options.length > 0) {
          return toCompletionResult(attempt, suggestions, context.pos);
        }
      }
    } catch {
      // No suggestions when they can't be loaded: the bar works without them
    }
    return null;
  };

  const toCompletionResult = (typing: Typing, { from, options }: Suggestions, to: number): CompletionResult => {
    const sections = [...new Set(options.map(({ section }) => section))];
    return {
      from: from ?? typing.from,
      to,
      filter: false,
      options: options.map((suggestion): SuggestionCompletion => ({
        label: suggestion.label,
        detail: suggestion.detail,
        section: suggestion.section ? { name: suggestion.section, rank: sections.indexOf(suggestion.section) } : undefined,
        apply: (view, _completion, start, end) => pick(view, suggestion, start, end),
        suggestion,
      })),
    };
  };

  const pick = (view: EditorView, { pick: action }: Suggestion, from: number, to: number) => {
    switch (action.do) {
      case 'search':
        closeCompletion(view);
        search();
        break;
      case 'write':
        write(view, action.text, from, to);
        if (action.thenSuggest) {
          // After the text is in the bar: the suggestions for what follows it
          setTimeout(() => startCompletion(view));
        }
        break;
      case 'pill':
        write(view, `${encodeEntityToken(action)} `, from, to);
        break;
    }
  };

  const write = (view: EditorView, text: string, from: number, to: number) => {
    view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.complete' });
  };

  // → and ← on a suggestion that can be opened; on other suggestions they move the cursor, as always
  const openWith = (direction: 'opens' | 'parent') => (view: EditorView) => {
    const key = getSelectedSuggestion(view.state)?.[direction];
    if (key === undefined) {
      return false;
    }
    openSuggestion(view, key);
    return true;
  };

  const keys = Prec.highest(keymap.of([
    { key: 'ArrowRight', run: openWith('opens') },
    { key: 'ArrowLeft', run: openWith('parent') },
    { key: 'Tab', run: (view) => completionStatus(view.state) === 'active' && acceptCompletion(view) },
  ]));

  const renderIcon = ({ suggestion }: SuggestionCompletion) => {
    const icon = suggestion.type ? autocomplete.icon?.(suggestion.type)?.cloneNode(true) as SVGElement | undefined : undefined;
    if (icon) {
      icon.classList = `cm-entity-icon ${iconClassName ?? ''}`.trim();
    }
    return icon ?? null;
  };

  const renderNote = ({ suggestion }: SuggestionCompletion) => {
    if (!suggestion.note) {
      return null;
    }
    const note = document.createElement('span');
    note.className = 'cm-suggestion-note';
    note.textContent = suggestion.note;
    return note;
  };

  const renderOpenButton = ({ suggestion }: SuggestionCompletion, _state: EditorState, view: EditorView) => {
    if (suggestion.opens === undefined) {
      return null;
    }
    // Not a button for the keyboard: the list has → for this, and the focus stays in the bar
    const button = document.createElement('span');
    button.className = 'cm-suggestion-open';
    button.textContent = '›';
    button.title = `Show what is below ${suggestion.label}`;
    button.setAttribute('aria-hidden', 'true');
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openSuggestion(view, suggestion.opens!);
    });
    return button;
  };

  const render = (renderPart: (completion: SuggestionCompletion, state: EditorState, view: EditorView) => Node | null) =>
    (completion: Completion, state: EditorState, view: EditorView) =>
      ('suggestion' in completion ? renderPart(completion as SuggestionCompletion, state, view) : null);

  return [
    opened,
    keys,
    autocompletion({
      icons: false,
      override: [source],
      // A click in the list would otherwise take the focus from the bar
      closeOnBlur: true,
      addToOptions: [
        { render: render(renderIcon), position: 20 },
        { render: render(renderNote), position: 90 },
        { render: render(renderOpenButton), position: 95 },
      ],
    }),
  ];
}

function getSelectedSuggestion(state: EditorState): Suggestion | undefined {
  const completion = completionStatus(state) === 'active' ? selectedCompletion(state) : null;
  return completion && 'suggestion' in completion ? (completion as SuggestionCompletion).suggestion : undefined;
}

// Waits until the typing has stopped for a moment. False when more was typed in the meantime
function pause(ms: number, context: CompletionContext): Promise<boolean> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(!context.aborted), ms);
  });
}
