import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from './copyToClipboard';

describe('copyToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('copies the text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyToClipboard('foo')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('foo');
  });

  it('is unavailable without a clipboard', async () => {
    vi.stubGlobal('navigator', {});
    expect(await copyToClipboard('foo')).toBe('unavailable');
  });

  it('fails when writing is rejected', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyToClipboard('foo')).toBe('failed');
  });
});
