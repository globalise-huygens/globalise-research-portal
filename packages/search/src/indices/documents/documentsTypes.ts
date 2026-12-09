import type { DocumentIndexModel } from '../indexTypes';

export type DocumentSearchResult = DocumentIndexModel & {
  type: 'document';
  // Where it is in the archive, from the archive down to its inventory number
  archive: string[];
  name: string;
  // The settlements that it was sent from, which are parts of its line too: those with the card of their place
  settlements?: string[];
  // How many snippets of its text a result shows at first: none when its text does not match the
  // search, and three at most. The snippets themselves are asked per document
  shownSnippets: number;
};

export type ElasticDocument = {
  identifier: string;
  name: string;
  title: string;
  // The settlement that the document was sent from, or several of them with a comma between them
  settlement?: string;
  scanCount?: number;
  // The levels of the archive above the document, with a bullet between them
  archiveDescription?: string;
  dateBegin?: string;
  dateEnd?: string;
};
