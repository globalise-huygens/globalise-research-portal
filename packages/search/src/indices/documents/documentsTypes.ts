import type { DocumentIndexModel } from '../indexTypes';

export type DocumentSearchResult = DocumentIndexModel & {
  type: 'document';
  archive: string[];
  name: string;
  mentions: string[];
};

export type ElasticDocument = {
  identifier: string;
  name: string;
  title: string;
  settlement: string;
  // TODO: once documents index is updated, make required:
  dateBegin?: string;
  dateEnd?: string;
  // TODO: once documents index is updated, remove:
  startDate?: string;
  endDate?: string;
  scanCount?: number;
  archiveDescription?: string;
};