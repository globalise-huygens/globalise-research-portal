export type CopyResult = 'copied' | 'unavailable' | 'failed';

export const copyMessages: Record<CopyResult, string> = {
  copied: 'Link copied.',
  unavailable: 'Copy is unavailable in this browser.',
  failed: 'Could not copy the link.',
};

export async function copyToClipboard(text: string): Promise<CopyResult> {
  if (!navigator.clipboard) {
    return 'unavailable';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
