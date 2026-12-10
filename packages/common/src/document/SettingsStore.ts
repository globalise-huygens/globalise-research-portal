import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TranscriptionMode = 'diplomatic' | 'line-by-line' | 'translation';
export type MobileManifestView = 'scan' | 'text';
export type MobilePanelView = 'toc' | 'inventory';
export type MobileView = 'viewer' | MobilePanelView;
export type DesktopSettings = {
  paneRatio: number;
};
export type MobileSettings = {
  selectedView: MobileView;
  selectedManifestView: MobileManifestView;
};
export type ResponsiveSettings = {
  desktop: DesktopSettings;
  mobile: MobileSettings;
};
export type SidebarSettings = {
  isExpanded: boolean;
  sections: string[];
};
export type SettingsState = {
  sidebar: SidebarSettings;
  transcriptionMode: TranscriptionMode;
  transcriptionScale: number;
  responsive: ResponsiveSettings;
};

const defaultSettings: SettingsState = {
  sidebar: { isExpanded: true, sections: ['inventory', 'toc'] },
  transcriptionMode: 'line-by-line',
  transcriptionScale: 100,
  responsive: {
    desktop: {
      paneRatio: 0.5,
    },
    mobile: {
      selectedView: 'viewer',
      selectedManifestView: 'text',
    },
  },
};

export const useSettingsStore = create<SettingsState>()(
  /**
   * Persist settings to localStorage
   * Increment version to overwrite previous versions:
   */
  persist(() => ({ ...defaultSettings }), { name: 'settings', version: 0 }),
);

export function useSidebarSettings() {
  return useSettingsStore((state) => state.sidebar);
}

export function setSidebarSettings(
  update: SidebarSettings | ((current: SidebarSettings) => SidebarSettings),
) {
  useSettingsStore.setState(({ sidebar }) => ({
    sidebar: typeof update === 'function' ? update(sidebar) : update,
  }));
}

export function usePaneRatio() {
  return useSettingsStore((state) => state.responsive.desktop.paneRatio);
}

export function useTranscriptionMode() {
  return useSettingsStore((state) => state.transcriptionMode);
}

export function useTranscriptionScale() {
  return useSettingsStore((state) => state.transcriptionScale);
}

export function useMobileSettings() {
  return useSettingsStore((state) => state.responsive.mobile);
}

export function setPaneRatio(paneRatio: number) {
  setResponsiveSettings({ desktop: { paneRatio } });
}

export function setTranscriptionScale(transcriptionScale: number) {
  useSettingsStore.setState({ transcriptionScale: transcriptionScale });
}

export function setTranscriptionMode(transcriptionMode: TranscriptionMode) {
  useSettingsStore.setState({ transcriptionMode });
}

export function setMobileSettings(settings: Partial<MobileSettings>) {
  const { mobile } = useSettingsStore.getState().responsive;
  setResponsiveSettings({ mobile: { ...mobile, ...settings } });
}

export function resetScaling() {
  const { transcriptionScale, responsive } = defaultSettings;
  useSettingsStore.setState({ transcriptionScale });
  setResponsiveSettings({ desktop: responsive.desktop });
}

function setResponsiveSettings(settings: Partial<ResponsiveSettings>) {
  useSettingsStore.setState(({ responsive }) => ({ responsive: { ...responsive, ...settings } }));
}
