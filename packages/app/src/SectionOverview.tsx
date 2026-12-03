import { Fragment } from 'react';
import { Link } from 'react-aria-components';
import { IconArrowRight } from '@globalise/design';
import type { Root, RootContent } from 'hast';
import type { Options } from 'hast-util-to-jsx-runtime';
import { renderHtmlTree } from './renderHtmlTree.ts';

export function SectionOverview({ tree, components }: {
  tree: Root;
  components?: Options['components'];
}) {
  return (
    <div className="prose section-overview">
      {tree.children.map((node, index) => {
        const card = getSectionCard(node);
        if (!card) {
          return (
            <Fragment key={index}>
              {renderHtmlTree({ type: 'root', children: [node] }, components)}
            </Fragment>
          );
        }
        return (
          <Link className="section-card" href={card.href} key={index}>
            <h3>{renderHtmlTree({ type: 'root', children: card.title })}</h3>
            <p>{renderHtmlTree({ type: 'root', children: card.description })}</p>
            <IconArrowRight width="24" height="24" aria-hidden="true"/>
          </Link>
        );
      })}
    </div>
  );
}

function getSectionCard(node: RootContent) {
  if (node.type !== 'element' || node.tagName !== 'p') {
    return null;
  }
  const [first, ...description] = node.children;
  if (first?.type !== 'element' || first.tagName !== 'strong') {
    return null;
  }
  const [link] = first.children;
  if (first.children.length !== 1 || link?.type !== 'element'
    || link.tagName !== 'a') {
    return null;
  }
  const href = link.properties.href;
  const hasPlainDescription = description.every((child) => child.type === 'text');
  if (typeof href !== 'string' || !href.startsWith('/content/')
    || !hasPlainDescription) {
    return null;
  }
  return { href, title: link.children, description };
}
