import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import { orThrow } from '../util/orThrow.ts';

export type Config = z.infer<typeof ConfigSchema>;

const ConfigSchema = z.object({
  databasePath: z.string(),
  contentDir: z.string(),
  elasticsearchUrl: z.url().default('https://search.globalise.nl'),
  kweepeerUrl: z.url().default('https://kweepeer.dev.huc.knaw.nl'),
});

const configPathEnvKey = 'GLOBALISE_CONFIG';

let config: Config | undefined;

export function readConfig(): Config {
  config ??= loadConfig(getConfigPath());
  return config;
}

function getConfigPath() {
  return process.env[configPathEnvKey]
    ?? orThrow(`${configPathEnvKey} is not set`);
}

export function loadConfig(path: string): Config {
  const json = JSON.parse(readFileSync(path, 'utf8'));
  const validated = ConfigSchema.parse(json);
  const { databasePath, contentDir, ...urls } = validated;
  const configDir = dirname(path);
  return {
    databasePath: resolve(configDir, databasePath),
    contentDir: resolve(configDir, contentDir),
    ...urls,
  };
}
