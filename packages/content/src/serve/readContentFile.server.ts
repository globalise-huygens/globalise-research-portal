import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readConfig } from '@globalise/common/config';

export function readContentFile(path: string): Promise<string> {
  return readFile(toContentPath(path), 'utf8');
}

export function readContentAsset(path: string): Promise<Buffer<ArrayBuffer>> {
  return readFile(toContentPath(path));
}

function toContentPath(path: string): string {
  return join(readConfig().contentDir, path);
}
