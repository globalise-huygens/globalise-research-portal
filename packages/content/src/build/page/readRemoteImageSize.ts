import { imageSize } from 'image-size';

const byteLimit = 128 * 1024;
const timeoutMs = 5000;

/** Probe a bounded header buffer, then cancel the remaining response stream. */
async function probeImage(src: string) {
  const response = await fetch(src, {
    headers: { Range: `bytes=0-${byteLimit - 1}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Image request failed');
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(byteLimit);
  let length = 0;
  try {
    while (length < byteLimit) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      const chunk = value as Uint8Array;
      const part = chunk.subarray(0, byteLimit - length);
      bytes.set(part, length);
      length += part.length;
      try {
        const size = imageSize(bytes.subarray(0, length));
        if (size.width && size.height) {
          return size;
        }
      } catch {
        // The header may span multiple chunks. Stop at the fixed byte limit.
      }
    }
    throw new Error('Image dimensions unavailable in the bounded header');
  } finally {
    await reader.cancel();
  }
}

/** Cache repeated URLs and limit the build to four concurrent probes. */
export function createRemoteImageSizer() {
  const cache = new Map<string, ReturnType<typeof probeImage>>();
  const slots: Promise<unknown>[] = Array.from({ length: 4 }, () => Promise.resolve());
  let nextSlot = 0;
  return (src: string) => {
    const cached = cache.get(src);
    if (cached) {
      return cached;
    }
    const index = nextSlot++ % slots.length;
    const probe = slots[index].then(() => probeImage(src));
    slots[index] = probe.catch(() => undefined);
    cache.set(src, probe);
    return probe;
  };
}

export type RemoteImageSizer = ReturnType<typeof createRemoteImageSizer>;
