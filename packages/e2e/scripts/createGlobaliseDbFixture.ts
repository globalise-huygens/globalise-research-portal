import { mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

// Documents opened by the e2e tests in src/
const documentIds = ['NL-HaNA_1.04.02_1100_0770-0807'];

const [fullDbPath] = process.argv.slice(2);
if (!fullDbPath) {
  throw new Error('Usage: node createGlobaliseDbFixture.ts <path to full globalise.db>');
}

const database = new DatabaseSync(`file:${fullDbPath}?immutable=1`, { readOnly: true });
const { sql: createTable } = database
  .prepare("select sql from sqlite_master where type = 'table' and name = 'document_text_range_mappings'")
  .get() as { sql: string };
const selectRows = database.prepare('select * from document_text_range_mappings where document_id = ? order by id');

const lines = [`${createTable};`];
for (const documentId of documentIds) {
  const rows = selectRows.all(documentId) as Record<string, number | string>[];
  if (!rows.length) {
    throw new Error(`No document_text_range_mappings rows for ${documentId}`);
  }
  for (const row of rows) {
    lines.push(`INSERT INTO document_text_range_mappings VALUES(${Object.values(row).map(toSqlValue).join(',')});`);
  }
}

const fixtureFile = new URL('../fixtures/globalise.sql', import.meta.url);
mkdirSync(new URL('./', fixtureFile), { recursive: true });
writeFileSync(fixtureFile, `${lines.join('\n')}\n`);
console.log(`Wrote ${lines.length - 1} rows to ${fixtureFile.pathname}`);

function toSqlValue(value: number | string): string {
  return typeof value === 'number' ? String(value) : `'${value.replaceAll("'", "''")}'`;
}
