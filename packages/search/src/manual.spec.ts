import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fields/fieldRegistry';
import { getQueryMessages } from './indices/documents/queryMessages';
import readQuery from './indices/documents/readQuery';

// The user manual (MANUAL.md at the root) is the guide to the query language. These tests keep it
// true: every example in it is read by the search as the manual says, and it has every field

const manual = readFileSync(new URL('../../../MANUAL.md', import.meta.url), 'utf8');

type Table = { header: string[]; rows: string[][] };

// The text of a section: from its heading to the next heading of the same level or higher
function section(heading: string): string {
  const level = heading.indexOf(' ');
  const start = manual.indexOf(`\n${heading}\n`);
  expect(start, `the section "${heading}"`).toBeGreaterThan(-1);
  const rest = manual.slice(start + heading.length + 2);
  const end = rest.search(new RegExp(`^#{1,${level}} `, 'm'));
  return end === -1 ? rest : rest.slice(0, end);
}

// The cells of a row of a table. A `|` inside code is part of the code
function toCells(row: string): string[] {
  return (row.match(/(`[^`]*`|[^|`])+/g) ?? []).map((cell) => cell.trim());
}

function tables(text: string): Table[] {
  const found: Table[] = [];
  let table: Table | undefined;
  for (const line of text.split('\n')) {
    if (!line.trimStart().startsWith('|')) {
      table = undefined;
    } else if (!table) {
      table = { header: toCells(line), rows: [] };
      found.push(table);
    } else if (!/^[\s|:-]+$/.test(line)) {
      table.rows.push(toCells(line));
    }
  }
  return found;
}

// The table of a section whose first column has this heading
function table(heading: string, firstColumn: string): Table {
  const found = tables(section(heading)).find(({ header }) => header[0] === firstColumn);
  expect(found, `the table "${firstColumn}" of "${heading}"`).toBeDefined();
  return found!;
}

// What is written as code in a cell: the queries of an example
const codeOf = (cell = '') => [...cell.matchAll(/`([^`]+)`/g)].map(([, code]) => code);

const parse = (source: string) => getQuery(source, { fields: fieldRegistry });

// Everything that the search bar says about a query: what the parser and the registry find
function messagesOf(source: string): { errors: string[]; all: string[] } {
  const { query, diagnostics } = parse(source);
  const registry = getQueryMessages(query ?? undefined);
  return {
    errors: [...diagnostics.filter(({ severity }) => severity === 'error'), ...registry.errors].map(({ message }) => message),
    all: [...diagnostics, ...registry.errors].map(({ message }) => message),
  };
}

describe('MANUAL.md', () => {
  const examples = [
    ...table('## The query language at a glance', 'To find').rows.flatMap(([, , example]) => codeOf(example)),
    ...table('### Words', 'Query').rows.flatMap(([queries]) => codeOf(queries)),
    ...table('### Fields', 'Query').rows.flatMap(([queries]) => codeOf(queries)),
    ...table('### Fields', 'Field').rows.flatMap(([, , , example]) => codeOf(example)),
    ...table('### The earlier way of writing', 'Query').rows.flatMap(([query]) => codeOf(query)),
  ];

  it('has examples', () => {
    expect(examples.length).toBeGreaterThan(80);
  });

  it.each([...new Set(examples)])('has an example that is searched without an error: %s', (example) => {
    expect(messagesOf(example).errors).toEqual([]);
    expect(parse(example).query).not.toBeNull();
  });

  it.each(table('### Mistakes in a query', 'You write').rows.flatMap(([queries, message]) =>
    codeOf(queries).map((query) => [query, message])),
  )('says about the mistake %s what the search bar says', (query, message) => {
    // The cell starts with the message, and can say more after it
    const said = messagesOf(query).all;
    expect(said.some((text) => message.startsWith(text)), `${JSON.stringify(said)} for “${message}”`).toBe(true);
  });

  it.each(table('### The query in a sentence', 'You write').rows.flatMap(([query, sentence]) =>
    codeOf(query).map((source) => [source, sentence])),
  )('reads %s back as the line under the bar does', (source, sentence) => {
    expect(readQuery(parse(source).query ?? undefined)).toBe(sentence);
  });

  it('lists every field of the query language, with the other names it can be written with', () => {
    const listed = table('### Fields', 'Field').rows.flatMap(([field, aliases]) => [...codeOf(field), ...codeOf(aliases)]);
    const fields = fieldRegistry.filter(({ earlier }) => !earlier).flatMap(({ name, aliases = [] }) => [name, ...aliases]);

    expect(listed.sort()).toEqual(fields.map((name) => `${name}:`).sort());
  });

  it('names the fields of the earlier query language', () => {
    const earlier = section('### The earlier way of writing');

    for (const { name } of fieldRegistry.filter((field) => field.earlier)) {
      expect(earlier).toContain(`\`${name}:`);
    }
  });
});
