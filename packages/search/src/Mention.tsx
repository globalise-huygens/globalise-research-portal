import { Link } from 'react-aria-components';
import { useSearch } from '@globalise/router';
import { cn } from '@globalise/design';
import classes from './Mention.module.css';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import { toSnippetHref, toSnippetLabel } from './indices/documents/snippetLink';
import type { Snippet } from './indices/documents/snippets';
import SnippetText from './SnippetText';

type MentionProps = {
  document: DocumentSearchResult;
  snippet: Snippet;
  // Whether the snippet says which text it is from: for a document with snippets of its translation
  namesText: boolean;
};

export default function Mention({ document, snippet, namesText }: MentionProps) {
  const urlParams = useSearch({ from: '/search' });
  const label = toSnippetLabel(snippet, namesText);
  return (
    <li className={classes.mention}>
      <Link
        href={toSnippetHref(document.name, snippet, urlParams)}
        data-test="snippet"
        className={cn(classes.link, namesText && classes.named)}
      >
        {label && <span className={classes.scan} data-test="snippet-scan">{label}</span>}
        <span><SnippetText text={snippet.text} marks={snippet.marks}/></span>
      </Link>
    </li>
  );
}
