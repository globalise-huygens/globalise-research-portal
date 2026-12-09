import { Fragment } from 'react';
import type { PageMeta } from '@globalise/content';
import { toContentHref } from '@globalise/router';
import type { Root, RootContent } from 'hast';
import type { Options } from 'hast-util-to-jsx-runtime';
import { ContentCards } from './ContentCards.tsx';
import { renderHtmlTree } from './renderHtmlTree.ts';

export function GuideOverview({ tree, guides, components }: {
  tree: Root;
  guides: PageMeta[];
  components?: Options['components'];
}) {
  const contentTree = withoutContributorTemplates(tree);
  const guidesByHref = new Map(
    guides.map((guide) => [toContentHref(guide.slug), guide]),
  );

  return (
    <div className="guide-overview">
      <section id="research-guides" aria-label="Research guides">
        {contentTree.children.map((node, index) => {
          const list = getGuideList(node, guidesByHref);
          if (!list) {
            return (
              <div className="prose introduction" key={index}>
                {renderHtmlTree({ type: 'root', children: [node] }, components)}
              </div>
            );
          }
          return (
            <Fragment key={index}>
              <ContentCards
                pages={list.guides}
                label="Research guide"
                action="Read guide"
                heading="h3"
                showAuthors
              />
              {list.relatedTree && (
                <div className="prose introduction">
                  {renderHtmlTree(list.relatedTree, components)}
                </div>
              )}
            </Fragment>
          );
        })}
      </section>
    </div>
  );
}

function getGuideList(node: RootContent, guidesByHref: Map<string, PageMeta>) {
  if (node.type !== 'element' || node.tagName !== 'ul') {
    return null;
  }
  const guides: PageMeta[] = [];
  const related: typeof node.children = [];
  for (const item of node.children) {
    if (item.type === 'text' && !item.value.trim()) {
      continue;
    }
    if (item.type !== 'element' || item.tagName !== 'li') {
      return null;
    }
    const links = item.children.filter((child) =>
      child.type === 'element' && child.tagName === 'a',
    );
    const href = links[0]?.type === 'element' && links[0].properties.href;
    const guide = typeof href === 'string' ? guidesByHref.get(href) : undefined;
    if (!guide) {
      return null;
    }
    guides.push(guide);
    if (links.length > 1) {
      related.push(item);
    }
  }
  if (!guides.length) {
    return null;
  }
  const relatedTree: Root | undefined = related.length > 0
    ? { type: 'root', children: [{ ...node, children: related }] }
    : undefined;
  return { guides, relatedTree };
}

function withoutContributorTemplates(tree: Root): Root {
  const start = tree.children.findIndex((node) =>
    isSectionHeading(node)
      && node.type === 'element'
      && node.children.length === 1
      && node.children[0].type === 'text'
      && node.children[0].value === 'Contributor templates',
  );
  if (start < 0) {
    return tree;
  }
  const end = tree.children.findIndex((node, index) =>
    index > start && isSectionHeading(node),
  );
  return {
    ...tree,
    children: [
      ...tree.children.slice(0, start),
      ...tree.children.slice(end < 0 ? tree.children.length : end),
    ],
  };
}

function isSectionHeading(node: RootContent): boolean {
  return node.type === 'element' && node.tagName === 'h2';
}
