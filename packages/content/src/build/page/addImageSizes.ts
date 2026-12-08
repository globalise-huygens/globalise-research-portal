import { createRemoteImageSizer, type RemoteImageSizer } from './readRemoteImageSize.ts';
import { existsSync } from 'node:fs';
import { imageSizeFromFile } from 'image-size/fromFile';
import { visit } from 'unist-util-visit';
import { createWarningIssue } from '../Issue.ts';
import { isLocal, resolveLink } from './validateLocalLinks.ts';
import type { Element, Root } from 'hast';
import type { VFile } from 'vfile';
import type { Issue } from '../Issue.ts';

/**
 * Size images, so browsers reserve their space before they load
 *
 * Invalidate unreadable images, as warnings
 */
export async function addImageSizes(tree: Root, source: VFile, remoteImages: RemoteImageSizer = createRemoteImageSizer()): Promise<Issue[]> {
  const images: Element[] = [];
  visit(tree, 'element', (node) => {
    if (node.tagName === 'img') {
      images.push(node);
    }
  });
  for (const [index, image] of images.entries()) {
    // The first body image may be above the fold; preserve explicit author hints.
    image.properties.loading ??= index === 0 ? 'eager' : 'lazy';
    image.properties.decoding ??= 'async';
  }
  const issues = await Promise.all(images.map((image) => addImageSize(image, source, remoteImages)));
  return issues.filter((issue) => issue !== undefined);
}

async function addImageSize(image: Element, source: VFile, remoteImages: RemoteImageSizer): Promise<Issue | undefined> {
  const { src, width, height } = image.properties;
  if (typeof src !== 'string' || width || height) {
    return;
  }
  const local = isLocal(src);
  if (!local && !src.startsWith('https://')) {
    return;
  }
  const file = local ? resolveLink(source, src) : undefined;
  if (file && !existsSync(file)) {
    return;
  }
  try {
    const size = file ? await imageSizeFromFile(file) : await remoteImages(src);
    image.properties.width = size.width;
    image.properties.height = size.height;
  } catch {
    const reason = `Unreadable image \`${src}\``;
    return createWarningIssue(reason, 'unreadable-image', image.position);
  }
}
