import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { VFile } from 'vfile';
import { addImageSizes } from './addImageSizes.ts';
import type { Element, Properties, Root } from 'hast';

describe(addImageSizes.name, () => {
  let source: VFile;

  beforeEach(() => {
    const contentDir = mkdtempSync(join(tmpdir(), 'content-'));
    writeFileSync(
      join(contentDir, 'foo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>',
    );
    writeFileSync(join(contentDir, 'baz.png'), 'qux');
    source = new VFile({ cwd: contentDir, path: join(contentDir, 'bar.md') });
  });

  it('sizes local images', async () => {
    const image = createImage({ src: '/foo.svg' });
    await addImageSizes(createTree(image), source);
    expect(image.properties).toEqual({ src: '/foo.svg', width: 40, height: 20, loading: 'eager', decoding: 'async' });
  });

  it('keeps sizes set by the author', async () => {
    const image = createImage({ src: '/foo.svg', width: 10 });
    await addImageSizes(createTree(image), source);
    expect(image.properties).toEqual({ src: '/foo.svg', width: 10, loading: 'eager', decoding: 'async' });
  });

  it('keeps unavailable external and missing images usable', async () => {
    const external = createImage({ src: 'https://foo.bar/baz.png' });
    const missing = createImage({ src: '/qux.png' });
    const remoteImages = () => Promise.reject(new Error('Unavailable image'));
    await addImageSizes(createTree(external, missing), source, remoteImages);
    expect(external.properties).toEqual({ src: 'https://foo.bar/baz.png', loading: 'eager', decoding: 'async' });
    expect(missing.properties).toEqual({ src: '/qux.png', loading: 'lazy', decoding: 'async' });
  });

  it('sizes HTTPS images and keeps them usable if the probe fails', async () => {
    const image = createImage({ src: 'https://images.example.org/scan.jpg' });
    const issues = await addImageSizes(createTree(image), source, () => Promise.resolve({ width: 800, height: 600, type: 'jpg' }));
    expect(issues).toEqual([]);
    expect(image.properties).toMatchObject({ width: 800, height: 600 });
  });

  it('defers later body images while respecting explicit loading hints', async () => {
    const first = createImage({ src: '/foo.svg' });
    const second = createImage({ src: '/foo.svg' });
    const explicit = createImage({ src: '/foo.svg', loading: 'eager', decoding: 'sync' });
    await addImageSizes(createTree(first, second, explicit), source);
    expect(first.properties.loading).toBe('eager');
    expect(second.properties.loading).toBe('lazy');
    expect(explicit.properties).toMatchObject({ loading: 'eager', decoding: 'sync' });
  });

  it('reports unreadable images as warnings', async () => {
    const image = createImage({ src: '/baz.png' });
    const issues = await addImageSizes(createTree(image), source);
    expect(image.properties).toEqual({ src: '/baz.png', loading: 'eager', decoding: 'async' });
    expect(issues).toMatchObject([{ ruleId: 'unreadable-image', level: 'warning' }]);
  });
});

function createImage(properties: Properties): Element {
  return { type: 'element', tagName: 'img', properties, children: [] };
}

function createTree(...children: Element[]): Root {
  return { type: 'root', children };
}
