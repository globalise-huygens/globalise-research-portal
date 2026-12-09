import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { loadConfig } from './readConfig';

describe('loadConfig', () => {
  it('resolves paths against the config dir', () => {
    const path = writeConfig({ databasePath: 'foo.db', contentDir: '/bar' });
    const config = loadConfig(path);
    expect(config.databasePath).toBe(join(dirname(path), 'foo.db'));
    expect(config.contentDir).toBe('/bar');
  });

  it('defaults the search backend urls', () => {
    const path = writeConfig({ databasePath: 'foo.db', contentDir: 'bar' });
    const config = loadConfig(path);
    expect(config.elasticsearchUrl).toBe('https://search.globalise.nl');
    expect(config.kweepeerUrl).toBe('https://kweepeer.dev.huc.knaw.nl');
  });

  it('throws without database path', () => {
    const path = writeConfig({ contentDir: 'bar' });
    expect(() => loadConfig(path)).toThrow('databasePath');
  });
});

function writeConfig(config: object): string {
  const path = join(mkdtempSync(join(tmpdir(), 'config-')), 'config.json');
  writeFileSync(path, JSON.stringify(config));
  return path;
}
