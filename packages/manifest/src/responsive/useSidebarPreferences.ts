import { useEffect, type SetStateAction } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const defaults = { isExpanded: true, sections: ['inventory', 'toc'] };
type SidebarPreferences = typeof defaults;

const useSidebarStore = create<SidebarPreferences>()(persist(() => defaults, {
  name: 'manifest-sidebar',
  storage: createJSONStorage(() => ({
    getItem: (key) => {
      try { return sessionStorage.getItem(key); } catch { return null; }
    },
    setItem: (key, value) => {
      try { sessionStorage.setItem(key, value); } catch { /* Storage is optional. */ }
    },
    removeItem: (key) => {
      try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
    },
  })),
  skipHydration: true,
  merge: (saved, current) => {
    const value = saved as Partial<SidebarPreferences> | undefined;
    return {
      isExpanded: typeof value?.isExpanded === 'boolean' ? value.isExpanded : current.isExpanded,
      sections: Array.isArray(value?.sections)
        && value.sections.every((id) => id === 'inventory' || id === 'toc')
        ? value.sections : current.sections,
    };
  },
}));

function setPreferences(update: SetStateAction<SidebarPreferences>) {
  useSidebarStore.setState(update);
}

export function useSidebarPreferences() {
  const preferences = useSidebarStore();
  useEffect(() => { void useSidebarStore.persist.rehydrate(); }, []);
  return [preferences, setPreferences] as const;
}
