import type { PageMeta } from '@globalise/content';
import { toContentHref } from '@globalise/router';
import type { Root, RootContent } from 'hast';
import type { Options } from 'hast-util-to-jsx-runtime';
import { ContentCards } from './ContentCards.tsx';
import { renderHtmlTree } from './renderHtmlTree.ts';
import { SectionOverview } from './SectionOverview.tsx';

export function GuideOverview({ tree, guides, components }: {
  tree: Root;
  guides: PageMeta[];
  components?: Options['components'];
}) {
  const guideHrefs = new Set([
    toContentHref('research-guides'),
    ...guides.map((guide) => toContentHref(guide.slug)),
  ]);
  const firstGuideLink = tree.children.findIndex((node) =>
    hasGuideLink(node, guideHrefs),
  );
  const heading = tree.children.slice(0, firstGuideLink)
    .findLastIndex(isSectionHeading);
  if (firstGuideLink < 0 || heading < 0) {
    return <SectionOverview tree={tree} components={components}/>;
  }
  const nextHeading = tree.children.findIndex((node, index) =>
    index > heading && isSectionHeading(node),
  );
  const sectionEnd = nextHeading < 0 ? tree.children.length : nextHeading;
  const firstHeading = tree.children.findIndex(isSectionHeading);
  const pageIntroduction = {
    ...tree,
    children: tree.children.slice(0, firstHeading),
  };
  const before = {
    ...tree,
    children: tree.children.slice(firstHeading, heading),
  };
  const introduction = {
    ...tree,
    children: tree.children.slice(heading, firstGuideLink),
  };
  const after = { ...tree, children: tree.children.slice(sectionEnd) };

  return (
    <div className="guide-overview">
      <div className="prose introduction">
        {renderHtmlTree(pageIntroduction, components)}
      </div>
      <SectionOverview tree={before} components={components}/>
      <section id="research-guides" aria-label="Research guides">
        <div className="prose introduction">
          {renderHtmlTree(introduction, components)}
        </div>
        <ContentCards
          pages={guides}
          label="Research guide"
          action="Read guide"
          heading="h3"
          showAuthors
        />
      </section>
      <SectionOverview tree={after} components={components}/>
    </div>
  );
}

function isSectionHeading(node: RootContent): boolean {
  return node.type === 'element' && node.tagName === 'h2';
}

function hasGuideLink(node: RootContent, hrefs: Set<string>): boolean {
  if (node.type !== 'element') {
    return false;
  }
  if (node.tagName === 'a' && typeof node.properties.href === 'string') {
    return hrefs.has(node.properties.href);
  }
  return node.children.some((child) => hasGuideLink(child, hrefs));
}
