import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_FORMATS,
  EXPORT_RESOLUTIONS,
  buildExportFilename,
  clampWebGLRenderSize,
  computeExportLayout,
  formatFileSize,
  getExportMimeType,
  getExportResolution,
} from './canvas-export';

test('EXPORT_RESOLUTIONS covers 1080p, 4K, 6K, and 8K at exact 16:9 pixel dimensions', () => {
  assert.deepEqual(
    EXPORT_RESOLUTIONS.map((r) => [r.id, r.width, r.height]),
    [
      ['1080p', 1920, 1080],
      ['4k', 3840, 2160],
      ['6k', 6144, 3456],
      ['8k', 7680, 4320],
    ]
  );
  assert.equal(getExportResolution('8k').width, 7680);
  assert.equal(getExportResolution('6k').height, 3456);
});

test('formats map to exact MIME types and descriptive filenames', () => {
  assert.deepEqual(
    EXPORT_FORMATS.map((f) => f.id),
    ['png', 'webp', 'jpg']
  );
  assert.equal(getExportMimeType('png'), 'image/png');
  assert.equal(getExportMimeType('webp'), 'image/webp');
  assert.equal(getExportMimeType('jpg'), 'image/jpeg');

  assert.equal(buildExportFilename('4k', 'png', false), 'light-trail-4k.png');
  assert.equal(buildExportFilename('8k', 'webp', true), 'light-trail-mockup-8k.webp');
  assert.equal(buildExportFilename('6k', 'jpg', true), 'light-trail-mockup-6k.jpg');
});

test('computeExportLayout calculates full-bleed and left/right split mockup rectangles accurately', () => {
  const full = computeExportLayout({
    width: 3840,
    height: 2160,
    includeMockup: false,
    mockupSide: 'left',
    mockupSplit: 50,
  });
  assert.deepEqual(full.trailRect, { x: 0, y: 0, width: 3840, height: 2160 });
  assert.equal(full.editorialRect, null);

  const leftSplit = computeExportLayout({
    width: 7680,
    height: 4320,
    includeMockup: true,
    mockupSide: 'left',
    mockupSplit: 45,
  });
  assert.deepEqual(leftSplit.trailRect, { x: 0, y: 0, width: 3456, height: 4320 });
  assert.deepEqual(leftSplit.editorialRect, { x: 3456, y: 0, width: 4224, height: 4320 });

  const rightSplit = computeExportLayout({
    width: 1920,
    height: 1080,
    includeMockup: true,
    mockupSide: 'right',
    mockupSplit: 50,
  });
  assert.deepEqual(rightSplit.editorialRect, { x: 0, y: 0, width: 960, height: 1080 });
  assert.deepEqual(rightSplit.trailRect, { x: 960, y: 0, width: 960, height: 1080 });
});

test('clampWebGLRenderSize preserves aspect ratio when GPU viewport limit is below 8K', () => {
  assert.deepEqual(clampWebGLRenderSize(7680, 4320, 16384, 16384), {
    width: 7680,
    height: 4320,
  });
  assert.deepEqual(clampWebGLRenderSize(7680, 4320, 4096, 4096), {
    width: 4096,
    height: 2304,
  });
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB');
});
