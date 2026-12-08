import { createRemoteImageSizer } from './page/readRemoteImageSize.ts';
import { addIssues } from './Issue.ts';
import { buildPage } from './page/buildPage.ts';
import { readSources } from './readSources.ts';
import { buildPageLinks } from './buildPageLinks.ts';
import { validateSlugs } from './validateSlugs.ts';
import type { VFile } from 'vfile';
import type { ContentPage } from '../ContentPage.ts';

export type ContentBuild = {
  sources: VFile[];
  pages: ContentPage[];
};

export async function buildContent(contentDir: string): Promise<ContentBuild> {
  const sources = await readSources(contentDir);
  const remoteImages = createRemoteImageSizer();
  const builds = validateSlugs(await Promise.all(sources.map((source) => buildPage(source, remoteImages))));
  for (const { source, issues } of builds) {
    addIssues(source, issues);
  }
  const pages = builds
    .map(({ page }) => page)
    .filter((page) => !!page);
  buildPageLinks(pages);
  return { sources, pages };
}
