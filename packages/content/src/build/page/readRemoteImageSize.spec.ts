import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRemoteImageSizer } from './readRemoteImageSize';

const src = 'https://images.example.org/scan.png';
const png = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10,
  0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 4, 176, 0, 0, 2, 118,
]);

afterEach(() => vi.unstubAllGlobals());

describe('remote image size probes', () => {
  it('reads split headers, sends a bounded Range request, and caches repeated URLs', async () => {
    const request = vi.fn().mockImplementation(() => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(png.subarray(0, 12));
        controller.enqueue(png.subarray(12));
        controller.close();
      },
    }), { status: 206 }));
    vi.stubGlobal('fetch', request);
    const size = createRemoteImageSizer();
    const [first, second] = await Promise.all([size(src), size(src)]);
    expect(first).toMatchObject({ width: 1200, height: 630 });
    expect(second).toEqual(first);
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(src, expect.objectContaining({
      headers: { Range: 'bytes=0-131071' },
      signal: expect.any(AbortSignal),
    }));
  });

  it('cancels the response after finding dimensions even when Range is ignored', async () => {
    const cancel = vi.fn();
    const bytes = new Uint8Array(256 * 1024);
    bytes.set(png);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) { controller.enqueue(bytes); },
      cancel,
    }))));
    expect(await createRemoteImageSizer()(src)).toMatchObject({ width: 1200, height: 630 });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('stops at the byte limit when no dimensions can be read', async () => {
    const cancel = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(256 * 1024)); },
      cancel,
    }))));
    await expect(createRemoteImageSizer()(src)).rejects.toThrow('bounded header');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('propagates request failure so the content build can report a warning', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Missing', { status: 404 })));
    await expect(createRemoteImageSizer()(src)).rejects.toThrow('request failed');
  });

  it('limits concurrent requests across different pages', async () => {
    let active = 0;
    let peak = 0;
    const releases: (() => void)[] = [];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
      return new Response(png);
    }));
    const size = createRemoteImageSizer();
    const probes = Array.from({ length: 10 }, (_, index) => size(`${src}?image=${index}`));
    while (releases.length < 4) {
      await Promise.resolve();
    }
    expect(active).toBe(4);
    while (releases.length || active) {
      releases.splice(0).forEach((release) => release());
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await Promise.all(probes);
    expect(peak).toBe(4);
  });
});
