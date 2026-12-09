import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { settlementSeparator } from '../../fields/fieldRegistry';
import { toPeriod } from '../dateText';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { shownSnippets } from './snippets';

const archiveSeparator = '•';

export function toDocumentResult(hit: SearchHit<ElasticDocument>): DocumentSearchResult {
  const { identifier, name, title, settlement = '', scanCount, archiveDescription = '', dateBegin, dateEnd } = hit._source!;
  // The index joins the settlements of a document that was sent from more than one: `Batavia,Surat`
  const settlements = [...new Set(settlement.split(settlementSeparator).map((part) => part.trim()).filter(Boolean))];
  return {
    id: identifier,
    type: 'document',
    title,
    period: toPeriod(dateBegin, dateEnd),
    subline: [
      ...(scanCount ? [`${scanCount} ${scanCount === 1 ? 'scan' : 'scans'}`] : []),
      ...settlements,
    ],
    ...(settlements.length > 0 && { settlements }),
    archive: archiveDescription.split(archiveSeparator).map((level) => level.trim()).filter(Boolean),
    name,
    // Of its text and of its translation together
    shownSnippets: Math.min(Object.values(hit.highlight ?? {}).flat().length, shownSnippets),
  };
}
