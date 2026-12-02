import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime, type Options } from 'hast-util-to-jsx-runtime';
import type { ReactNode } from 'react';
import type { Root } from 'hast';

export function renderHtmlTree(
  tree: Root,
  components?: Options['components'],
): ReactNode {
  return toJsxRuntime(tree, { Fragment, jsx, jsxs, components }) as ReactNode;
}
