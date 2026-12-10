import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { orThrow } from '@globalise/common';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';

const archiveSeparator = '•';

export function toDocumentResult(hit: SearchHit<ElasticDocument>): DocumentSearchResult {
  const source = hit._source ?? orThrow('No _source in hit');
  const archive = (source.archiveDescription ?? '')
    .split(archiveSeparator)
    .map((level) => level.trim())
    .filter(Boolean);
  const scans = source.scanCount ? `${source.scanCount} scan(s)` : '';
  return {
    id: source.identifier,
    type: 'document',
    title: source.title,
    // TODO: once documents index is updated, remove fallback:
    begin: source.dateBegin ?? source.startDate ?? '',
    end: source.dateEnd ?? source.endDate ?? '',
    subline: [scans, source.settlement].filter(Boolean),
    archive,
    name: source.name,
    mentions: hit.highlight?.annotatedText ?? [],
  };
}