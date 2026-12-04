import {
  history,
  undo,
  redo,
  undoDepth,
  redoDepth,
  standardKeymap,
  historyKeymap,
  isolateHistory,
} from '@codemirror/commands';
import { EditorState, Compartment, Prec, Text } from '@codemirror/state';
import { closeCompletion, startCompletion } from '@codemirror/autocomplete';
import { EditorView, ViewUpdate, keymap } from '@codemirror/view';
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  bracketMatching,
  syntaxTree,
  HighlightStyle,
} from '@codemirror/language';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { tags as t } from '@lezer/highlight';
import getQuery from './getQuery';
import createEntitiesPlugin from './createEntitiesPlugin';
import createSuggestions from './suggestions';
import createImplicitOperatorsPlugin from './implicitOperators';
import createDiagnostics, { hasErrors } from './diagnostics';
import { toQueryChange, type QueryEdit } from './queryEdits';
import LuceneLanguageSupport, { wildcardTag } from './lucene/LuceneLanguageSupport';

import { type Extension } from '@codemirror/state';
import type { QueryDiagnostic } from './lucene/ast/types';
import {
  type HighlightConfig,
  type Query,
  type ThemeConfig,
} from './SearchFieldConfig';
import type SearchFieldConfig from './SearchFieldConfig';

export default class SearchField {
  private readonly config: SearchFieldConfig;
  private readonly view: EditorView;
  // The problems of the query, when the query syntax is on
  private readonly diagnostics?: ReturnType<typeof createDiagnostics>;
  // The query that the page has: the one it started with, searched last or was given with setQuery
  private pageQuery: string;

  constructor(parent: Element, config: Partial<SearchFieldConfig> = {}) {
    this.config = {
      query: '',
      enableHistory: false,
      enableLuceneQuerySyntax: false,
      defaultOperator: 'and',
      ...config,
    };

    this.pageQuery = this.config.query;

    if (this.config.enableLuceneQuerySyntax) {
      this.diagnostics = createDiagnostics({
        getDiagnostics: (state) => this.getQuery(state).diagnostics,
        delayMs: this.config.diagnosticsDelayMs ?? 600,
        classNames: { error: this.classNameOf('error'), warning: this.classNameOf('warning') },
      });
    }

    // The cursor starts at the end of the query, where what is typed or added next goes
    const doc = Text.of(this.config.query.split(/\r\n?|\n/));
    const state = EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: this.createExtensions(),
    });

    this.view = new EditorView({ parent, state });
    this.notify(state);
  }

  // Runs the search, unless the query has an error: then the error is shown and the search waits
  public search() {
    const query = this.getQuery();
    // Suggestions that are open or on their way are for a query that is now searched
    closeCompletion(this.view);
    this.diagnostics?.showDiagnostics(this.view);
    if (!this.diagnostics || !hasErrors(query.diagnostics)) {
      this.pageQuery = query.source;
      this.config.onSearch?.(query);
    }
  }

  // Follows the query of the page when it changes outside the bar, for example when the user goes
  // back to an earlier search. The query that the bar searched itself comes back here too: that one
  // is left alone, because the user may have typed on since.
  // The page may trim the query, so a space around it is no difference.
  public setQuery(query: string) {
    if (query.trim() === this.pageQuery.trim()) {return;}

    this.pageQuery = query;
    // The cursor goes to the end of the new text, which can be shorter than the query: the editor
    // reads `\r\n` as one line break
    const changes = this.view.state.changes({ from: 0, to: this.view.state.doc.length, insert: query });
    this.view.dispatch({ changes, selection: { anchor: changes.newLength } });
    this.diagnostics?.showDiagnostics(this.view);
  }

  public undo() {
    if (this.config.enableHistory) {
      undo(this.view);
    }
  }

  public redo() {
    if (this.config.enableHistory) {
      redo(this.view);
    }
  }

  public clear() {
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: '' },
    });
    this.view.focus();
  }

  // Writes what a query builder asks for around the selection or at the cursor, as one step to
  // undo. Where that leaves something to pick, the value of a field, the suggestions are shown
  public edit(edit: QueryEdit) {
    const { doc, selection } = this.view.state;
    const { suggest, ...change } = toQueryChange(edit, doc.toString(), selection.main, this.config.fields);
    this.view.dispatch({ ...change, scrollIntoView: true, annotations: isolateHistory.of('full'), userEvent: 'input' });
    this.view.focus();
    if (suggest) {
      // After the text is in the bar
      setTimeout(() => startCompletion(this.view));
    }
  }

  // Writes a text in place of a part of the query, as one step to undo, with the cursor after it:
  // for what changes or removes a pill. A part that is not in the text is left alone
  public replace({ from, to }: { from: number; to: number }, text: string) {
    if (from < 0 || from > to || to > this.view.state.doc.length) {return;}

    this.view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      annotations: isolateHistory.of('full'),
      userEvent: 'input',
    });
  }

  // Puts a query in the bar in place of what is there, as one step to undo, and searches it
  public searchFor(query: string) {
    const changes = { from: 0, to: this.view.state.doc.length, insert: query };
    this.view.dispatch({ changes, annotations: isolateHistory.of('full'), userEvent: 'input' });
    this.search();
  }

  public focus() {
    this.view.focus();
  }

  public destroy() {
    this.view.destroy();
  }

  private onUpdate(update: ViewUpdate) {
    if (
      !update.docChanged &&
      !update.transactions.some((tr) => tr.effects.length)
    )
    {return;}

    this.notify(update.state);
  }

  private notify(state: EditorState) {
    this.config.onUpdate?.({
      source: state.doc.toString(),
      canUndo: undoDepth(state) > 0,
      canRedo: redoDepth(state) > 0,
      diagnostics: this.diagnostics?.getShown(state) ?? [],
    });
  }

  // The query with all its problems: those of the parser and those of `validate`
  private getQuery(state: EditorState = this.view.state): Query {
    // The editor reads a long query in steps; a tree that does not cover the whole query yet is
    // not used, so the query is read again from its text
    const tree = syntaxTree(state);
    const query = getQuery(state.doc.toString(), {
      tree: tree.length === state.doc.length ? tree : undefined,
      defaultOperator: this.config.defaultOperator,
      fields: this.config.fields,
    });
    const diagnostics: QueryDiagnostic[] = [...query.diagnostics, ...(this.config.validate?.(query) ?? [])];
    return { ...query, diagnostics: diagnostics.sort((a, b) => a.from - b.from) };
  }

  private createExtensions(): Extension[] {
    const themeCompartment = new Compartment();
    const syntaxHighlightingCompartment = new Compartment();
    const hasBothThemes = this.config.theme?.dark && this.config.theme?.light;
    const hasBothHighlightThemes =
      this.config.theme?.dark?.highlight && this.config.theme?.light?.highlight;
    const prefersDarkMedia = window.matchMedia('(prefers-color-scheme: dark)');

    const theme = hasBothThemes
      ? themeCompartment.of(
        this.createTheme(
          prefersDarkMedia.matches,
          prefersDarkMedia.matches
            ? this.config.theme?.dark
            : this.config.theme?.light,
        ),
      )
      : this.config.theme?.dark
        ? this.createTheme(true, this.config.theme?.dark)
        : this.createTheme(false, this.config.theme?.light);

    const syntaxHighlightingExt = hasBothHighlightThemes
      ? syntaxHighlightingCompartment.of(
        this.createSyntaxHighlighting(
          prefersDarkMedia.matches,
          prefersDarkMedia.matches
            ? this.config.theme?.dark?.highlight
            : this.config.theme?.light?.highlight,
        ),
      )
      : this.config.theme?.dark
        ? this.createSyntaxHighlighting(
          true,
          this.config.theme?.dark?.highlight,
        )
        : this.createSyntaxHighlighting(
          false,
          this.config.theme?.light?.highlight,
        );

    if (hasBothThemes || hasBothHighlightThemes) {
      prefersDarkMedia.addEventListener('change', (e) => {
        if (hasBothThemes) {
          this.view.dispatch({
            effects: themeCompartment.reconfigure(
              this.createTheme(
                e.matches,
                e.matches ? this.config.theme?.dark : this.config.theme?.light,
              ),
            ),
          });
        }
        if (hasBothHighlightThemes) {
          this.view.dispatch({
            effects: syntaxHighlightingCompartment.reconfigure(
              this.createSyntaxHighlighting(
                e.matches,
                e.matches
                  ? this.config.theme?.dark?.highlight
                  : this.config.theme?.light?.highlight,
              ),
            ),
          });
        }
      });
    }

    return [
      theme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({
        spellcheck: 'false',
        autocapitalize: 'off',
        autocorrect: 'off',
        ...this.config.contentAttributes,
      }),
      EditorView.updateListener.of(this.onUpdate.bind(this)),
      this.createClearKey(),
      this.createKeymap(),
      this.config.enableHistory ? [history()] : [],
      this.config.autocomplete
        ? [
          createSuggestions({
            autocomplete: this.config.autocomplete,
            fields: this.config.fields,
            search: () => this.search(),
            iconClassName: this.classNameOf('icon'),
          }),
          createEntitiesPlugin(this.config.autocomplete, {
            entity: this.classNameOf('entity'),
            entityIcon: this.classNameOf('icon'),
            entityCross: this.classNameOf('cross'),
          }),
        ]
        : [],
      this.config.enableLuceneQuerySyntax
        ? [
          bracketMatching(),
          LuceneLanguageSupport(),
          syntaxHighlightingExt,
          createImplicitOperatorsPlugin(this.config.defaultOperator, this.classNameOf('implicitOperator')),
          this.diagnostics?.extension ?? [],
        ]
        : [],
    ];
  }

  // The class name that the theme gives to a part of the bar
  private classNameOf(part: 'entity' | 'icon' | 'cross' | 'implicitOperator' | 'error' | 'warning'): string | undefined {
    return this.config.theme?.light?.[part]?.className ?? this.config.theme?.dark?.[part]?.className;
  }

  private createTheme(dark: boolean, config?: ThemeConfig): Extension {
    return EditorView.theme(
      {
        '.cm-content': {
          padding: '0',
          // As wide as the bar and no wider, also with a pill that is longer than the bar
          minWidth: '0',
          fontFamily: config?.fontFamily ?? 'sans-serif',
        },
        '.cm-line': {
          padding: '0',
        },
        '&.cm-focused': {
          outline: 'none',
        },
        '.cm-entity': {
          display: 'inline-flex',
          alignItems: 'center',
          // One token on one line, never wider than the bar: a longer label is cut off
          maxWidth: '100%',
          whiteSpace: 'nowrap',
          padding: '0.2em',
          borderRadius: '0.2em',
          fontSize: '0.9em',
          backgroundColor: 'var(--cm-entity-color)',
          color: 'color-mix(in srgb, var(--cm-entity-color) 10%, black 90%);',
          ...config?.entity?.style,
        },
        '.cm-entity-opens': {
          cursor: 'pointer',
        },
        '.cm-entity-label': {
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
        '.cm-entity-icon': {
          flex: 'none',
          marginRight: '0.2em',
          width: '1em',
          height: '1em',
          ...config?.icon?.style,
        },
        '.cm-entity-cross': {
          flex: 'none',
          cursor: 'pointer',
          marginLeft: '0.2em',
          alignSelf: 'baseline',
          ...config?.cross?.style,
        },
        '.cm-implicit-operator': {
          margin: '0 0.35em 0 0',
          fontSize: '0.8em',
          fontStyle: 'italic',
          opacity: '0.6',
          userSelect: 'none',
          pointerEvents: 'none',
          ...config?.implicitOperator?.style,
        },
        '.cm-diagnostic-error': {
          textDecoration: 'underline wavy red',
          ...config?.error?.style,
        },
        '.cm-diagnostic-warning': {
          textDecoration: 'underline wavy orange',
          ...config?.warning?.style,
        },
        '.cm-tooltip.cm-tooltip-autocomplete': {
          '& > ul': {
            fontFamily: config?.fontFamilyAutocomplete ?? 'sans-serif',
          },
        },
        '.cm-suggestion-indent': {
          display: 'inline-block',
          width: 'calc(var(--cm-suggestion-depth, 0) * 1.25em)',
        },
        // Not on the screen, and read out
        '.cm-suggestion-level': {
          position: 'absolute',
          width: '1px',
          height: '1px',
          overflow: 'hidden',
          clipPath: 'inset(50%)',
          whiteSpace: 'nowrap',
        },
        '.cm-suggestion-note': {
          display: 'block',
          paddingLeft: 'calc(var(--cm-suggestion-depth, 0) * 1.25em)',
          fontSize: '0.9em',
          opacity: '0.7',
        },
        '.cm-suggestion-open': {
          float: 'right',
          padding: '0 0.5em',
          cursor: 'pointer',
        },
        '.cm-completionDetail': {
          display: 'block',
          fontSize: '0.9em',
          margin: '0',
        },
      },
      { dark },
    );
  }

  private createSyntaxHighlighting(
    dark: boolean,
    config?: HighlightConfig,
  ): Extension {
    return [
      ...(config
        ? [
          syntaxHighlighting(
            HighlightStyle.define(
              [
                { tag: t.literal, class: config?.word },
                { tag: wildcardTag, class: config?.wildcard },
                { tag: t.string, class: config?.string },
                { tag: t.operatorKeyword, class: config?.operatorKeyword },
                { tag: t.number, class: config?.number },
                { tag: t.modifier, class: config?.modifier },
                { tag: t.regexp, class: config?.regexp },
                { tag: t.escape, class: config?.escape },
                { tag: t.paren, class: config?.paren },
                { tag: t.function(t.variableName), class: config?.function },
                { tag: t.propertyName, class: config?.field },
                { tag: t.separator, class: config?.separator },
              ],
              { themeType: dark ? 'dark' : 'light' },
            ),
          ),
        ]
        : []),
      dark
        ? syntaxHighlighting(oneDarkHighlightStyle)
        : syntaxHighlighting(defaultHighlightStyle),
    ];
  }

  private createKeymap(): Extension {
    return keymap.of([
      {
        key: 'Enter',
        run: () => {
          this.search();
          return true;
        },
      },
      ...standardKeymap,
      ...(this.config.enableHistory ? historyKeymap : []),
    ]);
  }

  // Escape clears the bar. Suggestions that are shown are closed by the same key first, and then
  // what the page has open for the bar (`onEscape`); suggestions that are being looked up for the
  // first time are dropped, so that the key does not seem to do nothing. This goes before the keys
  // of the autocompletion, which would take the key in that case.
  private createClearKey(): Extension {
    return Prec.highest(keymap.of([{
      key: 'Escape',
      run: (view) => {
        // A list that is shown is closed first, also while it is being refreshed for the last key.
        // The editor does not say that it shows a list in that state, so the page is asked
        const showsList = view.dom.querySelector('.cm-tooltip-autocomplete') !== null;
        if (showsList) {return false;}
        if (this.config.onEscape?.()) {
          closeCompletion(view);
          return true;
        }
        if (view.state.doc.length === 0) {return false;}
        closeCompletion(view);
        this.clear();
        return true;
      },
    }]));
  }
}
