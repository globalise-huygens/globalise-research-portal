import { parser } from './lucene/parser';
import parseQuery from './lucene/ast/parseQuery';
import { entityTokensToLabels } from './entityToken';

import type { Tree } from '@lezer/common';
import type { ParseOptions } from './lucene/ast/parseQuery';
import type { Query } from './SearchFieldConfig';

export type GetQueryOptions = ParseOptions & {
  // The syntax tree of the source, when the editor has it already
  tree?: Tree;
};

export default function getQuery(source: string, { tree, ...options }: GetQueryOptions = {}): Query {
  return {
    source,
    lucene: entityTokensToLabels(source),
    ...parseQuery(source, tree ?? parser.parse(source), options),
  };
}
