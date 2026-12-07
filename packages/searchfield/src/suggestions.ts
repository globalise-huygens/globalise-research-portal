import {
  acceptCompletion,
  autocompletion,
  closeCompletion,
  completionStatus,
  currentCompletions,
  selectedCompletion,
  setSelectedCompletion,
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

type SuggestionsConfig = {
  autocomplete: AutocompleteConfig;
  fields?: readonly QueryField[];
  // Runs the search with the query as it is in the bar
  search: () => void;
  iconClassName?: string;
};

// A suggestion in the list, with where the text starts that picking from its list replaces
type SuggestionCompletion = Completion & { suggestion: Suggestion; from: number };

// The suggestion that was opened, by its key, and the start of the text that its list was for
type Opened = { key: string; from: number };

// A longer list that was asked for: how many times, and the line that is selected in it, which
// is where the list before it ended
type Longer = { times: number; select: number };

const notLonger: Longer = { times: 0, select: 0 };

const defaultDebounceMs = 150;
// How deep a suggestion sits in a tree, for the styles of its indent and its note
const depthProperty = '--cm-suggestion-depth';
// How much of the text after the cursor is looked at: enough for the end of a word or a closing quote
const maxLookAhead = 200;

/**
 * The suggestions of the search bar: a list under what is being typed, from `autocomplete.suggest`.
 * A suggestion with something below or above it in a hierarchy can be opened: → or its button
 * shows what is below it, ← what is above it, in place of the list.
 */
export default function createSuggestions({ autocomplete, fields, search, iconClassName }: SuggestionsConfig): Extension {
  const open = StateEffect.define<Opened | null>();
  const opened = StateField.define<Opened | null>({
    create: () => null,
    update(value, transaction) {
      const effect = transaction.effects.find((candidate) => candidate.is(open));
      if (effect) {
        return effect.value;
      }
      // Typing on leaves what was opened, and so does a list that closes: after Escape, a pick or a
      // search, the next list is for the text again
      return transaction.docChanged || completionStatus(transaction.state) === null ? null : value;
    },
  });

  // Typing on, and a list that closes, go back to the short list, as they leave what was opened
  const askMore = StateEffect.define<Longer>();
  const longer = StateField.define<Longer>({
    create: () => notLonger,
    update(value, transaction) {
      const effect = transaction.effects.find((candidate) => candidate.is(askMore));
      if (effect) {
        return effect.value;
      }
      return transaction.docChanged || completionStatus(transaction.state) === null ? notLonger : value;
    },
  });

  // An empty key goes back to the list for what is typed
  const openSuggestion = (view: EditorView, key: string, from: number) => {
    view.dispatch({ effects: open.of(key ? { key, from } : null) });
    startCompletion(view);
  };

  const source = async (context: CompletionContext): Promise<CompletionResult | null> => {
    const { state, pos } = context;
    const typing = getTyping(state.sliceDoc(0, pos), fields, state.sliceDoc(pos, Math.min(pos + maxLookAhead, state.doc.length)));
    if (!typing) {
      return null;
    }
    // Typing on stops this lookup: the editor only does so when it is asked to
    const controller = new AbortController();
    context.addEventListener('abort', () => controller.abort(), { onDocChange: true });

    try {
      const wasOpened = state.field(opened);
      if (wasOpened) {
        // What was opened is asked for at once, and replaces what the list it was opened from replaced
        const suggestions = await autocomplete.suggest({ typing, open: wasOpened.key, more: 0 }, controller.signal);
        return toCompletionResult(context, suggestions, wasOpened.from, typing.to);
      }
      // What is typed is asked for when the typing stops; a longer list for it at once
      const { times, select } = state.field(longer);
      if (times === 0 && !(await pause(autocomplete.debounceMs ?? defaultDebounceMs, context))) {
        return null;
      }
      for (const attempt of [typing, getWordsAfterValue(typing)]) {
        const suggestions = attempt && await autocomplete.suggest({ typing: attempt, more: times }, controller.signal);
        const result = attempt && toCompletionResult(context, suggestions, suggestions?.from ?? attempt.from, attempt.to);
        if (result || context.aborted) {
          if (result && times > 0) {
            // Once the longer list is shown: on at the line where the list before it ended
            setTimeout(() => !context.aborted && context.view?.dispatch({ effects: setSelectedCompletion(select) }));
          }
          return result;
        }
      }
    } catch {
      // No suggestions when they can't be loaded: the bar works without them
    }
    return null;
  };

  const toCompletionResult = (
    context: CompletionContext, suggestions: Suggestions | null, from: number, to: number,
  ): CompletionResult | null => {
    if (context.aborted || !suggestions || suggestions.options.length === 0) {
      return null;
    }
    const sections = [...new Set(suggestions.options.map(({ section }) => section))];
    return {
      from,
      to,
      filter: false,
      options: suggestions.options.map((suggestion): SuggestionCompletion => ({
        label: suggestion.label,
        detail: suggestion.detail,
        section: suggestion.section ? { name: suggestion.section, rank: sections.indexOf(suggestion.section) } : undefined,
        apply: (view, completion, start, end) => pick(view, suggestion, start, end, completion),
        suggestion,
        from,
      })),
    };
  };

  const pick = (view: EditorView, { pick: action }: Suggestion, from: number, to: number, completion: Completion) => {
    switch (action.do) {
      case 'more': {
        // The longer list takes the place of this one, and goes on where this line was
        const select = Math.max(currentCompletions(view.state).indexOf(completion), 0);
        view.dispatch({ effects: askMore.of({ times: view.state.field(longer).times + 1, select }) });
        startCompletion(view);
        break;
      }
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

  // A text that ends in a space takes the place of a space that follows, so that a pick in the
  // middle of a query leaves one space
  const write = (view: EditorView, text: string, from: number, to: number) => {
    const end = text.endsWith(' ') && view.state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to;
    view.dispatch({ changes: { from, to: end, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.complete' });
  };

  // → and ← on a suggestion that can be opened; on other suggestions they move the cursor, as always
  const openWith = (direction: 'opens' | 'parent') => (view: EditorView) => {
    const selected = getSelectedSuggestion(view.state);
    const key = selected?.suggestion[direction];
    if (!selected || key === undefined) {
      return false;
    }
    openSuggestion(view, key, selected.from);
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

  // The room before a suggestion in a tree, one step per level. It also marks the suggestion that
  // the tree is around
  const renderIndent = ({ suggestion }: SuggestionCompletion) => {
    if (suggestion.depth === undefined) {
      return null;
    }
    const indent = document.createElement('span');
    indent.className = `cm-suggestion-indent${suggestion.isCurrent ? ' cm-suggestion-current' : ''}`;
    indent.style.setProperty(depthProperty, String(suggestion.depth));
    // What the indent and the mark show, for a screen reader: read before the name of the line
    const level = document.createElement('span');
    level.className = 'cm-suggestion-level';
    level.textContent = `Level ${suggestion.depth + 1}${suggestion.isCurrent ? ', where you are' : ''}: `;
    indent.append(level);
    return indent;
  };

  const renderNote = ({ suggestion }: SuggestionCompletion) => {
    if (!suggestion.note) {
      return null;
    }
    const note = document.createElement('span');
    note.className = 'cm-suggestion-note';
    note.textContent = suggestion.note;
    // Under its label, also in a tree
    note.style.setProperty(depthProperty, String(suggestion.depth ?? 0));
    return note;
  };

  const renderOpenButton = ({ suggestion, from }: SuggestionCompletion, _state: EditorState, view: EditorView) => {
    if (suggestion.opens === undefined) {
      return null;
    }
    // Not a button for the keyboard: the list has → for this, and the focus stays in the bar
    const button = document.createElement('span');
    button.className = 'cm-suggestion-open';
    button.textContent = '›';
    // For a tooltip in the look of the page: the styles of the page show it
    button.dataset.hint = `Show what is below ${suggestion.label}`;
    button.setAttribute('aria-hidden', 'true');
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openSuggestion(view, suggestion.opens!, from);
    });
    return button;
  };

  const render = (renderPart: (completion: SuggestionCompletion, state: EditorState, view: EditorView) => Node | null) =>
    (completion: Completion, state: EditorState, view: EditorView) =>
      ('suggestion' in completion ? renderPart(completion as SuggestionCompletion, state, view) : null);

  return [
    opened,
    longer,
    keys,
    autocompletion({
      icons: false,
      override: [source],
      addToOptions: [
        { render: render(renderIndent), position: 10 },
        { render: render(renderIcon), position: 20 },
        { render: render(renderNote), position: 90 },
        { render: render(renderOpenButton), position: 95 },
      ],
    }),
  ];
}

function getSelectedSuggestion(state: EditorState): SuggestionCompletion | undefined {
  const completion = completionStatus(state) === 'active' ? selectedCompletion(state) : null;
  return completion && 'suggestion' in completion ? completion as SuggestionCompletion : undefined;
}

// Waits until the typing has stopped for a moment. False when more was typed in the meantime
function pause(ms: number, context: CompletionContext): Promise<boolean> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(!context.aborted), ms);
  });
}
