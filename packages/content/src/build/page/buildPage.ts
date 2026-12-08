import type { RemoteImageSizer } from './readRemoteImageSize.ts';
import { removePosition } from 'unist-util-remove-position';
import { addImageSizes } from './addImageSizes.ts';
import { convertToHtml } from './convertToHtml.ts';
import { parseMarkdown } from './parseMarkdown.ts';
import { readFrontMatter } from './readFrontMatter.ts';
import { validateFrontMatter } from './validateFrontMatter.ts';
import { validateLocalLinks } from './validateLocalLinks.ts';
import type { VFile } from 'vfile';
import type { ContentPage } from '../../ContentPage.ts';
import type { Issue } from '../Issue.ts';

export type PageBuild = {
  source: VFile;
  page?: ContentPage;
  issues: Issue[];
};

export async function buildPage(source: VFile, remoteImages?: RemoteImageSizer): Promise<PageBuild> {
  const markdown = parseMarkdown(source);
  const { frontMatter, issues: syntaxIssues } = readFrontMatter(markdown);
  if (!frontMatter) {
    return { source, issues: syntaxIssues };
  }
  const { meta, issues: fieldIssues } = validateFrontMatter(frontMatter, source.path);
  const tree = await convertToHtml(markdown, source);
  const linkIssues = validateLocalLinks(tree, source);
  const imageIssues = await addImageSizes(tree, source, remoteImages);
  removePosition(tree, { force: true });
  return {
    source,
    page: meta && { meta, tree },
    issues: [...fieldIssues, ...linkIssues, ...imageIssues],
  };
}
