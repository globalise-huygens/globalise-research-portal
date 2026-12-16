import { useEffect } from 'react';

export function toPageTitle(...parts: (string | undefined)[]): string {
  return [...parts, 'Globalise'].filter(Boolean).join(' - ');
}

export function usePageTitle(title?: string) {
  useEffect(() => {
    if (title) {
      document.title = title;
    }
  }, [title]);
}
