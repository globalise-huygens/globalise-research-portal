import { existsSync } from 'node:fs';
import { imageSizeFromFile } from 'image-size/fromFile';
import { visit } from 'unist-util-visit';
import { createWarningIssue } from '../Issue.ts';
import { isLocal, resolveLink } from './validateLocalLinks.ts';
import type { Element, Root } from 'hast';
import type { VFile } from 'vfile';
import type { Issue } from '../Issue.ts';

/**
 * Size local images, so browsers reserve their space before they load
 *
 * Invalidate unreadable images, as warnings
 */
export async function addImageSizes(tree: Root, source: VFile): Promise<Issue[]> {
  const images: Element[] = [];
  visit(tree, 'element', (node) => {
    if (node.tagName === 'img') {
      images.push(node);
    }
  });
  const issues = await Promise.all(images.map((image) => addImageSize(image, source)));
  return issues.filter((issue) => issue !== undefined);
}

async function addImageSize(image: Element, source: VFile): Promise<Issue | undefined> {
  const { src, width, height } = image.properties;
  if (typeof src !== 'string' || !isLocal(src) || width || height) {
    return;
  }
  const file = resolveLink(source, src);
  if (!existsSync(file)) {
    return;
  }
  try {
    const size = await imageSizeFromFile(file);
    image.properties.width = size.width;
    image.properties.height = size.height;
  } catch {
    const reason = `Unreadable image \`${src}\``;
    return createWarningIssue(reason, 'unreadable-image', image.position);
  }
}
