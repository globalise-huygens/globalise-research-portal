import { describe, expect, it } from 'vitest';
import { VFile } from 'vfile';
import { toHtml } from 'hast-util-to-html';
import { buildPage } from './buildPage.ts';
import type { Issue, IssueLevel } from '../Issue.ts';

const mdBody = `# Lorem

Ipsum *dolor* sit amet`;

const frontMatter = [
  'title: Foo',
  'slug: foo-bar',
  'summary: Bar',
  'type: foo',
  'status: bar',
  'authors: [Baz]',
  'featured: false',
  'hero: { src: /assets/foo.jpg, alt: Foo, caption: Bar, credit: Baz, source: Bas, licence: Bass }',
].join('\n');

describe(buildPage.name, () => {
  it('converts a markdown page to html', async () => {
    const md = createMarkdown(frontMatter, mdBody);
    const { page, issues } = await buildPage(createSource(md));
    expect(toHtml(page!.tree)).toBe('<h1>Lorem</h1>\n<p>Ipsum <em>dolor</em> sit amet</p>');
    expect(issues).toEqual([]);
  });

  it('reports both error and warning', async () => {
    const fields = frontMatter.replace('slug: foo-bar', 'slug: Foo Bar');
    const body = 'Lorem [ipsum](dolor.md)';
    const { page, issues } = await buildPage(createSource(createMarkdown(fields, body)));
    expect(page).toBeUndefined();
    expect(getReasons(issues, 'error')).toEqual([
      'Invalid required field `slug`: use lowercase letters, digits and hyphens',
    ]);
    expect(getReasons(issues, 'warning')).toEqual(['Unresolved link `dolor.md`']);
  });

  it('reads the page meta from the front matter', async () => {
    const { page } = await buildPage(createSource(createMarkdown(frontMatter)));
    expect(page?.meta).toEqual({
      path: 'a.md',
      title: 'Foo',
      slug: 'foo-bar',
      summary: 'Bar',
      type: 'foo',
      status: 'bar',
      authors: ['Baz'],
      featured: false,
      hero: { src: '/assets/foo.jpg', alt: 'Foo', caption: 'Bar', credit: 'Baz', source: 'Bas', licence: 'Bass' },
    });
  });

  it('reads optional fields from the front matter', async () => {
    const fields = `${frontMatter}\nsubtitle: Foo\ndatePublished: 2025-08-01`;
    const { page } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta).toMatchObject({ subtitle: 'Foo', datePublished: '2025-08-01' });
  });

  it('leaves out invalid optional fields with a warning', async () => {
    const fields = `${frontMatter}\ndatePublished: foo`;
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta.datePublished).toBeUndefined();
    expect(getReasons(issues, 'warning')).toEqual(['`datePublished` not included, `datePublished`: Invalid ISO date']);
  });

  it('leaves out empty optional fields without issues', async () => {
    const emptyHero = 'hero: { src: "", alt: "", caption: "", credit: "", source: "", licence: "" }';
    const fields = frontMatter.replace(/^hero: .*$/m, `${emptyHero}\nsubtitle: ""`);
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta.hero).toBeUndefined();
    expect(page?.meta.subtitle).toBeUndefined();
    expect(issues).toEqual([]);
  });

  it('leaves out a hero image outside the assets with a warning', async () => {
    const fields = frontMatter.replace('src: /assets/foo.jpg', 'src: foo.jpg');
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta.hero).toBeUndefined();
    expect(getReasons(issues, 'warning')).toEqual(['`hero` not included, `hero.src`: outside the assets']);
  });

  it('keeps hosted HTTPS hero images from the content front matter', async () => {
    const image = 'https://id.globalise.nl/hdl:20.500.14722/static/media/'
      + 'travel-writing-cropped-johan-nieuhof-journaal-van-zommige-nieuhof-johan.jpg';
    const fields = frontMatter.replace('src: /assets/foo.jpg', `src: ${image}`);
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta.hero?.src).toBe(image);
    expect(issues).toEqual([]);
  });

  it('leaves out a partly filled hero with a warning', async () => {
    const fields = frontMatter.replace('src: /assets/foo.jpg', 'src: ""');
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page?.meta.hero).toBeUndefined();
    expect(getReasons(issues, 'warning')).toEqual(['`hero` not included, `hero.src`: missing']);
  });

  it('skips a page without required fields with an error', async () => {
    const fields = frontMatter.replace('slug: foo-bar\n', '');
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page).toBeUndefined();
    expect(getReasons(issues, 'error')).toEqual(['Missing required field `slug`']);
  });

  it('skips a page with a slug the app cannot route to', async () => {
    const fields = frontMatter.replace('slug: foo-bar', 'slug: Foo Bar');
    const { page, issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(page).toBeUndefined();
    expect(issues).toMatchObject([{
      reason: 'Invalid required field `slug`: use lowercase letters, digits and hyphens',
      ruleId: 'invalid-field',
      level: 'error',
      place: { line: 3, column: 7 },
    }]);
  });

  it('treats an empty field as missing', async () => {
    const fields = frontMatter.replace('slug: foo-bar', 'slug: ""');
    const { issues } = await buildPage(createSource(createMarkdown(fields)));
    expect(getReasons(issues, 'error')).toEqual(['Missing required field `slug`']);
  });

  it('skips a page with invalid front matter with an error', async () => {
    const source = createSource(createMarkdown('title: Foo\nslug: [unclosed'));
    const { page, issues } = await buildPage(source);
    expect(page).toBeUndefined();
    expect(issues).toMatchObject([
      { ruleId: 'invalid-front-matter', level: 'error', place: { line: 3 } },
    ]);
  });

  it('keeps safe html and leaves out comments and scripts', async () => {
    const body = '<sup>1</sup><!-- a --><script>alert(1)</script>';
    const { page } = await buildPage(createSource(createValidMarkdown(body)));
    expect(toHtml(page!.tree)).toBe('<p><sup>1</sup></p>');
  });

  it('keeps video controls, source, poster and preload', async () => {
    const body = '<video controls preload="metadata" '
      + 'poster="https://example.com/poster.jpg" '
      + 'src="https://example.com/video.mp4"></video>';
    const { page } = await buildPage(createSource(createValidMarkdown(body)));

    expect(toHtml(page!.tree)).toBe(`<p>${body}</p>`);
  });

  it('removes unsafe video URLs, scripts and event handlers', async () => {
    const body = '<video controls autoplay onerror="alert(1)" '
      + 'src="javascript:alert(1)" poster="javascript:alert(2)">'
      + '<script>alert(3)</script></video>';
    const { page } = await buildPage(createSource(createValidMarkdown(body)));

    expect(toHtml(page!.tree)).toBe('<p><video controls></video></p>');
  });

  it('links footnote references to their footnotes', async () => {
    const source = createSource(createValidMarkdown('A[^1]\n\n[^1]: B'));
    const { page } = await buildPage(source);
    const html = toHtml(page!.tree);
    expect(html).toContain('href="#user-content-fn-1"');
    expect(html).toContain('id="user-content-fn-1"');
  });

  it('warns about local links to missing files only', async () => {
    const body = '[a](a.md) [b](https://foo.bar) [c](#c)';
    const source = createSource(createValidMarkdown(body));
    const { issues } = await buildPage(source);
    const reasons = getReasons(issues, 'warning');
    expect(reasons).toEqual(['Unresolved link `a.md`']);
  });

  it('reports the line of a link in the page itself', async () => {
    const source = createSource(createValidMarkdown('\n[a](a.md)'));
    const { issues } = await buildPage(source);
    expect(issues[0].place).toMatchObject({ start: { line: 12 } });
  });
});

function createSource(value: string): VFile {
  return new VFile({ cwd: import.meta.dirname, path: 'a.md', value });
}

function createMarkdown(yaml: string, body = ''): string {
  return `---\n${yaml}\n---\n${body}`;
}

function createValidMarkdown(body: string): string {
  return createMarkdown(frontMatter, body);
}

function getReasons(issues: Issue[], level: IssueLevel): string[] {
  return issues
    .filter((issue) => issue.level === level)
    .map((issue) => issue.reason);
}
