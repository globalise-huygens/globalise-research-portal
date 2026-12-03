import { useRef, type ComponentPropsWithoutRef } from 'react';
import { Link } from 'react-aria-components';
import { IconArrowLeftAlt } from '@globalise/design';
import { toContentHref, toHref } from '@globalise/router';
import { isBlogPost } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import { BlogPostView, PostHero } from './BlogPostView.tsx';
import { renderHtmlTree } from './renderHtmlTree.ts';
import { useQueryHighlight } from './useQueryHighlight.ts';
import { SectionOverview } from './SectionOverview.tsx';
import { GuideOverview } from './GuideOverview.tsx';
import { isResearchGuide } from './researchGuide.ts';
import type { ContentPage, PageMeta } from '@globalise/content';
import './ContentPageView.css';

type ContentPageViewProps = {
  page: ContentPage;
  query?: string;
  relatedPosts: BlogPostMeta[];
  guides: PageMeta[];
};

export function ContentPageView({
  page,
  query,
  relatedPosts,
  guides,
}: ContentPageViewProps) {
  const articleRef = useRef<HTMLElement>(null);
  useQueryHighlight(articleRef, page.tree, query);

  if (isBlogPost(page.meta)) {
    return (
      <BlogPostView
        meta={page.meta}
        tree={page.tree}
        query={query}
        relatedPosts={relatedPosts}
      />
    );
  }

  const [first] = page.tree.children;
  const startsWithTitle = first?.type === 'element' && first.tagName === 'h1';
  const body = startsWithTitle
    ? { ...page.tree, children: page.tree.children.slice(1) }
    : page.tree;
  const isSection = page.meta.type === 'section';
  const isExploreIndex = page.meta.path === 'pages/explore/index.md';
  const isGuide = isResearchGuide(page.meta);
  let layout = 'article';
  if (isExploreIndex) {
    layout = 'explore';
  } else if (isSection) {
    layout = 'section';
  } else if (isGuide) {
    layout = 'guide';
  }
  let content;
  if (isExploreIndex) {
    content = (
      <GuideOverview
        tree={body}
        guides={guides}
        components={{ table: ContentTable }}
      />
    );
  } else if (isSection) {
    content = (
      <SectionOverview tree={body} components={{ table: ContentTable }}/>
    );
  } else {
    content = (
      <div className="prose">
        {renderHtmlTree(body, { table: ContentTable })}
      </div>
    );
  }

  return (
    <main className="content-page" data-layout={layout}>
      <article ref={articleRef}>
        <header className="heading">
          <Link href={isGuide
            ? `${toContentHref('explore')}#research-guides`
            : toHref({ to: '/content' })}
          >
            <IconArrowLeftAlt width="16" height="16" aria-hidden="true"/>
            {isGuide ? 'Research guides' : 'Website content'}
          </Link>
          {isGuide && <p className="eyebrow">Research guides</p>}
          <h1>{page.meta.title}</h1>
          {page.meta.subtitle && (
            <p className="subtitle">{page.meta.subtitle}</p>
          )}
          <p className="summary">{page.meta.summary}</p>
          {isGuide && page.meta.authors.length > 0 && (
            <p className="byline">By {page.meta.authors.join(', ')}</p>
          )}
        </header>
        {isGuide && page.meta.hero && <PostHero hero={page.meta.hero}/>}
        {content}
      </article>
    </main>
  );
}

function ContentTable(props: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="table-scroll" role="region" aria-label="Table" tabIndex={0}>
      <table {...props}/>
    </div>
  );
}
