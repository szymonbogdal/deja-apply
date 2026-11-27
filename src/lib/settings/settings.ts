import { DEFAULT_THRESHOLDS } from '../matching/matcher';

export interface Settings {
  highThreshold: number;
  lowThreshold: number;
  autoImportPortalMarker: boolean;
  dimApplied: boolean;
  showSaveButton: boolean;
  showNotInterestedButton: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  highThreshold: DEFAULT_THRESHOLDS.high,
  lowThreshold: DEFAULT_THRESHOLDS.low,
  autoImportPortalMarker: true,
  dimApplied: true,
  showSaveButton: true,
  showNotInterestedButton: true,
};

const ratio = (value: unknown, fallback: number) =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;

const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

export function sanitizeSettings(raw: unknown): Settings {
  const s: Partial<Record<keyof Settings, unknown>> = raw && typeof raw === 'object' ? raw : {};
  const highThreshold = ratio(s.highThreshold, DEFAULT_SETTINGS.highThreshold);
  return {
    highThreshold,
    lowThreshold: Math.min(ratio(s.lowThreshold, DEFAULT_SETTINGS.lowThreshold), highThreshold),
    autoImportPortalMarker: flag(s.autoImportPortalMarker, DEFAULT_SETTINGS.autoImportPortalMarker),
    dimApplied: flag(s.dimApplied, DEFAULT_SETTINGS.dimApplied),
    showSaveButton: flag(s.showSaveButton, DEFAULT_SETTINGS.showSaveButton),
    showNotInterestedButton: flag(s.showNotInterestedButton, DEFAULT_SETTINGS.showNotInterestedButton),
  };
}
