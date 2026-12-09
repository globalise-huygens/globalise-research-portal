import type { DocumentIndexModel } from '../indexTypes';

export type DocumentSearchResult = DocumentIndexModel & {
  type: 'document';
  // Where it is in the archive, from the archive down to its inventory number
  archive: string[];
  name: string;
  // The settlement that it was sent from, which is a part of its line too: the one with the card of the place
  settlement?: string;
  // How many snippets of its text a result shows at first: none when its text does not match the
  // search, and three at most. The snippets themselves are asked per document
  shownSnippets: number;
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
  dateBegin?: string;
  dateEnd?: string;
};
