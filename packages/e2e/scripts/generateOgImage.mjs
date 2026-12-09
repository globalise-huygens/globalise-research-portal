import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const source = new URL('../../app/seo/', import.meta.url);
const output = new URL('../../app/public/og/globalise.png', import.meta.url);
let html = await readFile(new URL('card.html', source), 'utf8');
for (const [name, file, mime] of [
  ['logo', 'logo.svg', 'image/svg+xml'],
  ['manuscript', 'manuscript.jpg', 'image/jpeg'],
]) {
  const data = await readFile(new URL(file, source));
  html = html.replace(`{{${name}}}`, `data:${mime};base64,${data.toString('base64')}`);
}
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
  await mkdir(new URL('.', output), { recursive: true });
  await page.screenshot({ path: fileURLToPath(output) });
  console.log(`Created ${fileURLToPath(output)}`);
} finally {
  await browser.close();
}
