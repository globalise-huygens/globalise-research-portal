import { Link } from 'react-aria-components';
import { toViewerHref, useSearch } from '@globalise/router';
import { parseDocumentName } from '@globalise/common/uri';
import classes from './Mention.module.css';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import type { Snippet } from './indices/documents/snippets';
import SnippetText from './SnippetText';

type MentionProps = {
  document: DocumentSearchResult;
  snippet: Snippet;
};

export default function Mention({ document, snippet }: MentionProps) {
  const urlParams = useSearch({ from: '/search' });
  const range = parseDocumentName(document.name);
  const { text, marks, scan } = snippet;
  return (
    <li className={classes.mention}>
      <Link
        href={range && toViewerHref(range, {
          ...urlParams,
          snippet: text,
        })}
        data-test="snippet"
        className={classes.link}
      >
        {scan && <span className={classes.scan} data-test="snippet-scan">Scan {scan}</span>}
        <span><SnippetText text={text} marks={marks}/></span>
      </Link>
    </li>
  );
}
