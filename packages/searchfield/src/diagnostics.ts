import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view';
import type { EditorState, Extension } from '@codemirror/state';
import type { QueryDiagnostic } from './lucene/ast/types';

export type DiagnosticsConfig = {
  // The problems of the query as it is now
  getDiagnostics: (state: EditorState) => QueryDiagnostic[];
  // How long after the last key a new problem is shown
  delayMs: number;
  classNames: { error?: string; warning?: string };
};

/**
 * The problems of the query, underlined in the bar. A problem that is solved disappears at once. A
 * new problem is shown when the typing stops or the search is run, and not while a bracket or a
 * quote is still being typed.
 */
export default function createDiagnostics({ getDiagnostics, delayMs, classNames }: DiagnosticsConfig) {
  const show = StateEffect.define();

  const shown = StateField.define<QueryDiagnostic[]>({
    create: getDiagnostics,
    update(diagnostics, transaction) {
      if (transaction.effects.some((effect) => effect.is(show))) {
        return getDiagnostics(transaction.state);
      }
      return transaction.docChanged
        ? keepShown(diagnostics, getDiagnostics(transaction.state), (position) => transaction.changes.mapPos(position))
        : diagnostics;
    },
    provide: (field) => EditorView.decorations.compute([field], (state) =>
      Decoration.set(toUnderlines(state.field(field), state.doc.length).map(({ from, to, severity, message }) =>
        Decoration.mark({
          class: `cm-diagnostic cm-diagnostic-${severity} ${classNames[severity] ?? ''}`.trim(),
          attributes: { title: message },
        }).range(from, to)), true)),
  });

  const showDiagnostics = (view: EditorView) => view.dispatch({ effects: show.of(null) });

  const showWhenTypingStops = ViewPlugin.fromClass(class {
    private timer?: ReturnType<typeof setTimeout>;

    constructor(private readonly view: EditorView) {}

    update(update: ViewUpdate) {
      if (update.docChanged) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => showDiagnostics(this.view), delayMs);
      }
    }

    destroy() {
      clearTimeout(this.timer);
    }
  });

  const extension: Extension = [shown, showWhenTypingStops];
  return {
    extension,
    showDiagnostics,
    getShown: (state: EditorState) => state.field(shown),
  };
}

/**
 * The problems that were shown and are still there after an edit: those with the same message, and
 * those at the same place, since a message can quote the text that is being typed (“feest” is not
 * an event type). `mapPosition` gives the place of a shown problem after the edit.
 */
export function keepShown(
  shown: QueryDiagnostic[],
  current: QueryDiagnostic[],
  mapPosition: (position: number) => number = (position) => position,
): QueryDiagnostic[] {
  const places = shown.map(({ from, to, severity }) => ({ from: mapPosition(from), to: mapPosition(to), severity }));

  return current.filter((diagnostic) =>
    shown.some(({ message }) => message === diagnostic.message) ||
    places.some((place) =>
      place.severity === diagnostic.severity && place.from <= diagnostic.to && diagnostic.from <= place.to));
}

// The part of the text to underline for each problem: at least one character, inside the text
export function toUnderlines(diagnostics: QueryDiagnostic[], length: number): QueryDiagnostic[] {
  if (length === 0) {return [];}

  return diagnostics.map((diagnostic) => {
    const from = Math.min(Math.max(diagnostic.from, 0), length - 1);
    const to = Math.min(Math.max(diagnostic.to, from + 1), length);
    return { ...diagnostic, from, to };
  });
}

export function hasErrors(diagnostics: QueryDiagnostic[]): boolean {
  return diagnostics.some(({ severity }) => severity === 'error');
}
