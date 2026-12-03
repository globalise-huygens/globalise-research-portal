import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { toPeriodText } from '../dateText';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';

const archiveSeparator = '•';

export function toDocumentResult(hit: SearchHit<ElasticDocument>): DocumentSearchResult {
  const { identifier, name, title, settlement, scanCount, archiveDescription = '', startDate, endDate } = hit._source!;
  return {
    id: identifier,
    type: 'document',
    title,
    date: toPeriodText(startDate, endDate),
    subline: [
      ...(scanCount ? [`${scanCount} ${scanCount === 1 ? 'scan' : 'scans'}`] : []),
      ...(settlement ? [settlement] : []),
    ],
    archive: archiveDescription.split(archiveSeparator).map((level) => level.trim()).filter(Boolean),
    name,
    mentions: hit.highlight?.annotatedText ?? [],
  };
}
