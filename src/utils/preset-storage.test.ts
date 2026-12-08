import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIGHT_TRAIL_PROPS } from '../light-trail';
import {
  PRESET_STORAGE_KEY,
  createSavedPreset,
  deleteSavedPreset,
  loadSavedPresets,
  removeGradientStopAt,
  savePresetsToStorage,
  upsertSavedPreset,
} from './preset-storage';

test('removeGradientStopAt removes any individual stop while preserving at least 2 stops', () => {
  const stops = ['#2A6BFF', '#9FC4FF', '#FFD7EC', '#0B2EA8'];
  assert.deepEqual(removeGradientStopAt(stops, 1), ['#2A6BFF', '#FFD7EC', '#0B2EA8']);
  assert.deepEqual(removeGradientStopAt(stops, 0), ['#9FC4FF', '#FFD7EC', '#0B2EA8']);
  assert.deepEqual(removeGradientStopAt(stops, 3), ['#2A6BFF', '#9FC4FF', '#FFD7EC']);

  // Cannot drop below 2 stops
  const minStops = ['#111111', '#222222'];
  assert.deepEqual(removeGradientStopAt(minStops, 0), ['#111111', '#222222']);
  assert.deepEqual(removeGradientStopAt(stops, 99), stops);
});

test('preset storage saves, upserts, deletes, and reloads cleanly from localStorage', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const p1 = createSavedPreset(
    'Minimal Mono',
    { ...DEFAULT_LIGHT_TRAIL_PROPS, blur: 1.5, dither: 0.4, colors: ['#111111', '#FFFFFF'] },
    'p1',
    1000
  );
  const p2 = createSavedPreset(
    'Straight Beam',
    { ...DEFAULT_LIGHT_TRAIL_PROPS, flareCurve: 0, invertFunnel: 0.5 },
    'p2',
    2000
  );

  let list = upsertSavedPreset([], p1);
  list = upsertSavedPreset(list, p2);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'p2');

  // Upserting same name (case-insensitive) updates existing preset instead of duplicating
  const p1Updated = createSavedPreset(
    'minimal mono',
    { ...DEFAULT_LIGHT_TRAIL_PROPS, blur: 2.2 },
    'p1-new',
    3000
  );
  list = upsertSavedPreset(list, p1Updated);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'p1');
  assert.equal(list[0].config.blur, 2.2);

  assert.equal(savePresetsToStorage(list, mockStorage), true);
  assert.ok(mem.has(PRESET_STORAGE_KEY));

  const reloaded = loadSavedPresets(mockStorage);
  assert.equal(reloaded.length, 2);
  assert.equal(reloaded[0].name, 'minimal mono');
  assert.equal(reloaded[0].config.blur, 2.2);
  assert.equal(reloaded[1].config.flareCurve, 0);

  const afterDelete = deleteSavedPreset(reloaded, 'p1');
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, 'p2');
});

test('loadSavedPresets tolerates corrupt JSON gracefully', () => {
  const broken = { getItem: () => '{not valid json' };
  assert.deepEqual(loadSavedPresets(broken), []);
});
