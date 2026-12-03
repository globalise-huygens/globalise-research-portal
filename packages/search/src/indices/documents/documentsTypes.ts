import type { DocumentIndexModel } from '../indexTypes';

export type DocumentSearchResult = DocumentIndexModel & {
  type: 'document';
  // Where it is in the archive, from the archive down to its inventory number
  archive: string[];
  name: string;
  // The first snippets of its text that match the search, in the order of the text
  mentions: string[];
  // Whether its text has more snippets than those (documentSnippets.server.ts gives them)
  hasMoreMentions: boolean;
};

export type ElasticDocument = {
  identifier: string;
  name: string;
  title: string;
  // The settlement that the document was sent from
  settlement?: string;
  scanCount?: number;
  // The levels of the archive above the document, with a bullet between them
  archiveDescription?: string;
  startDate?: string;
  endDate?: string;
};
