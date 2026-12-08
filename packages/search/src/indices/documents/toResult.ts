import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { toPeriod } from '../dateText';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { shownSnippets } from './snippets';

const archiveSeparator = '•';

export function toDocumentResult(hit: SearchHit<ElasticDocument>): DocumentSearchResult {
  const { identifier, name, title, settlement, scanCount, archiveDescription = '', startDate, endDate } = hit._source!;
  return {
    id: identifier,
    type: 'document',
    title,
    period: toPeriod(startDate, endDate),
    subline: [
      ...(scanCount ? [`${scanCount} ${scanCount === 1 ? 'scan' : 'scans'}`] : []),
      ...(settlement ? [settlement] : []),
    ],
    ...(settlement && { settlement }),
    archive: archiveDescription.split(archiveSeparator).map((level) => level.trim()).filter(Boolean),
    name,
    // Of its text and of its translation together
    shownSnippets: Math.min(Object.values(hit.highlight ?? {}).flat().length, shownSnippets),
  };
}
