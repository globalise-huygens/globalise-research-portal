import { Link } from 'react-aria-components';
import { toViewerHref, useSearch } from '@globalise/router';
import { parseDocumentName } from '@globalise/common/uri';
import { MarkedText } from '@globalise/design';
import { isHit, parseAnnotatedText } from './elasticsearch/parseAnnotatedText';
import classes from './Mention.module.css';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';

type MentionProps = {
  document: DocumentSearchResult;
  snippet: string;
  // The number of the scan that the snippet is on, once it is known
  scan?: string;
  // Whether the scan is being looked up: its place is kept, so that the text does not move
  isLocating?: boolean;
};

export default function Mention({ document, snippet, scan, isLocating = false }: MentionProps) {
  const urlParams = useSearch({ from: '/search' });
  const range = parseDocumentName(document.name);
  const { plainText, segments } = parseAnnotatedText(snippet);
  return (
    <li className={classes.mention}>
      <Link
        href={range && toViewerHref(range, {
          ...urlParams,
          snippet: plainText,
        })}
        data-test="snippet"
        className={classes.link}
      >
        {(scan ?? isLocating) && (
          <span className={classes.scan} data-test="snippet-scan">Scan {scan ?? '…'}</span>
        )}
        <span><MarkedText text={plainText} ranges={segments.filter(isHit)}/></span>
      </Link>
    </li>
  );
}
