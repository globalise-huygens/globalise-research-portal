import {
  highlightingFor,
  LanguageSupport,
  LRLanguage,
  syntaxTree,
} from '@codemirror/language';
import { Prec, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  ViewUpdate,
} from '@codemirror/view';
import { styleTags, tags as t } from '@lezer/highlight';
import { parser } from './parser';
import type { DecorationSet } from '@codemirror/view';

const luceneParser = parser.configure({
  props: [
    styleTags({
      Term: t.literal,
      Phrase: t.string,

      And: t.operatorKeyword,
      Or: t.operatorKeyword,
      Not: t.operatorKeyword,
      NotIn: t.operatorKeyword,

      Tilde: t.modifier,
      Caret: t.modifier,

      Regex: t.regexp,
      '( )': t.paren,

      FunctionName: t.function(t.variableName),
      'FieldClause/Term': t.propertyName,
      ': ,': t.separator,
    }),
  ],
});

const luceneLanguage = LRLanguage.define({
  parser: luceneParser,
  languageData: {
    name: 'lucene',
  },
});

// The tag of the wildcards `*` and `?` in a word
export const wildcardTag = t.special(t.literal);

// Escapes are part of the Term, Phrase and Regex tokens, and wildcards of the Term token, so they never
// become nodes in the syntax tree. Mark them separately, using whatever class the active highlighter
// assigns to their tags.
const escapeNodes = ['Term', 'Phrase', 'Regex'];
// Match any escaped code point, including newlines and astral characters such as emoji, or a wildcard
// that is not escaped.
const escapeOrWildcardRegex = /\\[\s\S]|[*?]/gu;

function createTokenPartDecorations(view: EditorView): DecorationSet {
  const tree = syntaxTree(view.state);
  const toMark = (className: string | null) => (className ? Decoration.mark({ class: className }) : null);
  const escape = toMark(highlightingFor(view.state, [t.escape], tree.type));
  const wildcard = toMark(highlightingFor(view.state, [wildcardTag], tree.type));
  if (!escape && !wildcard) {return Decoration.none;}

  // Queries are short, so scan the whole tree rather than the visible ranges; this also guarantees
  // each node is visited once, as RangeSetBuilder requires sorted, non-repeating ranges.
  const builder = new RangeSetBuilder<Decoration>();
  tree.iterate({
    enter: (node) => {
      if (!escapeNodes.includes(node.name)) {return;}

      const text = view.state.doc.sliceString(node.from, node.to);
      for (const match of text.matchAll(escapeOrWildcardRegex)) {
        const isEscape = match[0].length > 1;
        const mark = isEscape ? escape : node.name === 'Term' ? wildcard : null;
        if (mark) {
          builder.add(node.from + match.index, node.from + match.index + match[0].length, mark);
        }
      }
    },
  });

  return builder.finish();
}

const tokenPartPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = createTokenPartDecorations(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state) ||
        update.transactions.some((tr) => tr.reconfigured)
      )
      {this.decorations = createTokenPartDecorations(update.view);}
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

export default function LuceneLanguageSupport() {
  // Higher precedence marks are drawn inside lower ones; this keeps the escape or wildcard inside the highlighted token.
  return new LanguageSupport(luceneLanguage, [Prec.highest(tokenPartPlugin)]);
}
