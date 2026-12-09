import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Requests cancelled during recording are saved with status -1, and HAR replay
// serves the first entry matching a URL, so remove them to replay the successful one
type Har = {
  log: { entries: { response: { status: number } }[] };
};

const browserFixturesDir = new URL('../fixtures/browser/', import.meta.url);

for (const fileName of readdirSync(browserFixturesDir).filter((name) => name.endsWith('.har'))) {
  const file = new URL(fileName, browserFixturesDir);
  const har = JSON.parse(readFileSync(file, 'utf8')) as Har;
  const entryCount = har.log.entries.length;
  har.log.entries = har.log.entries.filter((entry) => entry.response.status !== -1);
  writeFileSync(file, `${JSON.stringify(har, null, 2)}\n`);
  console.log(`${fileName}: removed ${entryCount - har.log.entries.length} of ${entryCount} entries with status -1`);
}
