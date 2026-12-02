import { syntaxTree } from '@codemirror/language';
import { Decoration, EditorView, ViewPlugin, ViewUpdate, WidgetType } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import type { Tree } from '@lezer/common';

export type ImplicitOperator = {
  // Where the operator is shown: at the start of the term after it
  at: number;
  word: 'and' | 'or' | 'near';
};

/**
 * The places where two terms follow each other without an operator between them. There the default
 * operator applies, and inside `( … )~N` the terms are near each other. The gaps are read from the
 * syntax tree, so they show how the query was split: in `person:jan pietersz` the gap is between
 * `person:jan` and `pietersz`.
 */
export function findImplicitOperators(tree: Tree, defaultOperator: 'and' | 'or'): ImplicitOperator[] {
  const operators: ImplicitOperator[] = [];

  tree.iterate({
    enter: ({ node }) => {
      if (node.name !== 'Query' && node.name !== 'Group') {return;}

      const word = node.getChild('Proximity') ? 'near' : defaultOperator;
      // Before the second term and every term after it. What the parser skips between two terms, a
      // loose comma or quote, stays with the term before it
      const terms = node.getChildren('Expression');
      terms.slice(1).forEach((term) => operators.push({ at: term.from, word }));
    },
  });

  return operators.sort((a, b) => a.at - b.at);
}

// The operator as a word in the bar. It is not part of the text: it can't be selected or deleted, and
// it is not copied.
class ImplicitOperatorWidget extends WidgetType {
  constructor(private readonly word: string, private readonly className: string) {
    super();
  }

  eq(other: ImplicitOperatorWidget) {
    return other.word === this.word && other.className === this.className;
  }

  toDOM() {
    const el = document.createElement('span');
    el.className = this.className;
    el.textContent = this.word;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  ignoreEvent() {
    return true;
  }
}

export default function createImplicitOperatorsPlugin(defaultOperator: 'and' | 'or', className?: string) {
  const classNames = `cm-implicit-operator ${className ?? ''}`.trim();

  const createDecorations = (view: EditorView): DecorationSet =>
    Decoration.set(findImplicitOperators(syntaxTree(view.state), defaultOperator).map(({ at, word }) =>
      Decoration.widget({ widget: new ImplicitOperatorWidget(word, classNames), side: -1 }).range(at)));

  return ViewPlugin.fromClass(class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = createDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        this.decorations = createDecorations(update.view);
      }
    }
  }, {
    decorations: (plugin) => plugin.decorations,
  });
}
