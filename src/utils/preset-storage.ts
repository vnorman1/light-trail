import { DEFAULT_LIGHT_TRAIL_PROPS, type LightTrailConfig } from '../light-trail';

export const PRESET_STORAGE_KEY = 'light-trail.saved-presets.v1';

export interface SavedPreset {
  id: string;
  name: string;
  createdAt: number;
  config: LightTrailConfig;
}

export function cloneConfig(config: LightTrailConfig): LightTrailConfig {
  return {
    ...config,
    colors: [...config.colors],
  };
}

export function sanitizePresetConfig(raw: unknown): LightTrailConfig {
  if (!raw || typeof raw !== 'object') {
    return cloneConfig(DEFAULT_LIGHT_TRAIL_PROPS);
  }
  const src = raw as Partial<LightTrailConfig>;
  const colors =
    Array.isArray(src.colors) &&
    src.colors.length >= 2 &&
    src.colors.every((c) => typeof c === 'string')
      ? src.colors.slice(0, 8)
      : [...DEFAULT_LIGHT_TRAIL_PROPS.colors];

  return {
    ...DEFAULT_LIGHT_TRAIL_PROPS,
    ...src,
    colors,
  };
}

export function removeGradientStopAt(colors: string[], index: number): string[] {
  if (!Array.isArray(colors) || colors.length <= 2) return [...colors];
  if (index < 0 || index >= colors.length) return [...colors];
  return colors.filter((_, i) => i !== index);
}

export function createSavedPreset(
  rawName: string,
  config: LightTrailConfig,
  id?: string,
  now = Date.now()
): SavedPreset {
  const trimmed = rawName.trim();
  const name = trimmed.length > 0 ? trimmed.slice(0, 48) : `Preset ${new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return {
    id: id ?? `preset-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: now,
    config: cloneConfig(config),
  };
}

export function upsertSavedPreset(
  presets: SavedPreset[],
  incoming: SavedPreset
): SavedPreset[] {
  const norm = incoming.name.trim().toLowerCase();
  const existingIdx = presets.findIndex(
    (p) => p.id === incoming.id || p.name.trim().toLowerCase() === norm
  );
  if (existingIdx >= 0) {
    const updated: SavedPreset = {
      ...presets[existingIdx],
      name: incoming.name,
      createdAt: incoming.createdAt,
      config: cloneConfig(incoming.config),
    };
    const rest = presets.filter((_, i) => i !== existingIdx);
    return [updated, ...rest];
  }
  return [incoming, ...presets];
}

export function deleteSavedPreset(
  presets: SavedPreset[],
  id: string
): SavedPreset[] {
  return presets.filter((p) => p.id !== id);
}

export function loadSavedPresets(
  storage?: Pick<Storage, 'getItem'> | null
): SavedPreset[] {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return [];
  try {
    const raw = target.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `preset-loaded-${idx}`,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 48)
            : `Preset ${idx + 1}`,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        config: sanitizePresetConfig(item.config),
      }));
  } catch {
    return [];
  }
}

export function savePresetsToStorage(
  presets: SavedPreset[],
  storage?: Pick<Storage, 'setItem'> | null
): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return false;
  try {
    target.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
}
