import type { ReactNode } from 'react';
import { describeAnnotations } from './fields/annotationTypes';
import type { Snippet, SnippetMark } from './indices/documents/snippets';
import classes from './SnippetText.module.css';

/**
 * The text of a snippet: what the search found in bold, and the annotations of the text in the
 * colours that the viewer gives them.
 */
export default function SnippetText({ text, marks }: Pick<Snippet, 'text' | 'marks'>) {
  const parts: ReactNode[] = [];
  let shownTo = 0;
  for (const mark of marks) {
    parts.push(text.slice(shownTo, mark.start), <Marked key={mark.start} mark={mark} text={text.slice(mark.start, mark.end)}/>);
    shownTo = mark.end;
  }
  return [...parts, text.slice(shownTo)];
}

function Marked({ mark, text }: { mark: SnippetMark; text: string }) {
  const annotation = describeAnnotations(mark.types);
  const marked = mark.isHit ? <mark>{text}</mark> : text;
  return annotation
    ? <span className={classes.annotation} data-presentation-family={annotation.family} title={annotation.label}>{marked}</span>
    : marked;
}
