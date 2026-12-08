export type ExportFormat = 'png' | 'webp' | 'jpg';

export type ExportResolutionId = '1080p' | '4k' | '6k' | '8k';

export interface ExportResolutionPreset {
  id: ExportResolutionId;
  label: string;
  width: number;
  height: number;
  dimensionsLabel: string;
}

export const EXPORT_RESOLUTIONS: readonly ExportResolutionPreset[] = [
  { id: '1080p', label: '1080p', width: 1920, height: 1080, dimensionsLabel: '1920 × 1080' },
  { id: '4k', label: '4K', width: 3840, height: 2160, dimensionsLabel: '3840 × 2160' },
  { id: '6k', label: '6K', width: 6144, height: 3456, dimensionsLabel: '6144 × 3456' },
  { id: '8k', label: '8K', width: 7680, height: 4320, dimensionsLabel: '7680 × 4320' },
] as const;

export const EXPORT_FORMATS: ReadonlyArray<{
  id: ExportFormat;
  label: string;
  mimeType: string;
  extension: string;
  lossy: boolean;
}> = [
  { id: 'png', label: 'PNG', mimeType: 'image/png', extension: 'png', lossy: false },
  { id: 'webp', label: 'WEBP', mimeType: 'image/webp', extension: 'webp', lossy: true },
  { id: 'jpg', label: 'JPG', mimeType: 'image/jpeg', extension: 'jpg', lossy: true },
] as const;

export interface ExportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExportLayoutOptions {
  width: number;
  height: number;
  includeMockup: boolean;
  mockupSide: 'left' | 'right';
  mockupSplit: number;
}

export interface ExportLayout {
  width: number;
  height: number;
  trailRect: ExportRect;
  editorialRect: ExportRect | null;
}

export function getExportResolution(id: ExportResolutionId): ExportResolutionPreset {
  return (
    EXPORT_RESOLUTIONS.find((r) => r.id === id) ?? EXPORT_RESOLUTIONS[0]
  );
}

export function getExportMimeType(format: ExportFormat): string {
  if (format === 'webp') return 'image/webp';
  if (format === 'jpg') return 'image/jpeg';
  return 'image/png';
}

export function buildExportFilename(
  resolution: ExportResolutionId,
  format: ExportFormat,
  includeMockup: boolean
): string {
  const suffix = includeMockup ? 'mockup-' : '';
  return `light-trail-${suffix}${resolution}.${format}`;
}

export function computeExportLayout(opts: ExportLayoutOptions): ExportLayout {
  const width = Math.max(1, Math.round(opts.width));
  const height = Math.max(1, Math.round(opts.height));

  if (!opts.includeMockup) {
    return {
      width,
      height,
      trailRect: { x: 0, y: 0, width, height },
      editorialRect: null,
    };
  }

  const clampedSplit = Math.max(20, Math.min(80, opts.mockupSplit));
  const trailWidth = Math.max(1, Math.round((width * clampedSplit) / 100));
  const editorialWidth = Math.max(1, width - trailWidth);

  if (opts.mockupSide === 'right') {
    return {
      width,
      height,
      editorialRect: { x: 0, y: 0, width: editorialWidth, height },
      trailRect: { x: editorialWidth, y: 0, width: trailWidth, height },
    };
  }

  return {
    width,
    height,
    trailRect: { x: 0, y: 0, width: trailWidth, height },
    editorialRect: { x: trailWidth, y: 0, width: editorialWidth, height },
  };
}

/**
 * Clamp requested WebGL render dimensions to hardware limits while preserving
 * exact aspect ratio so 6K/8K exports never lose WebGL context on constrained GPUs.
 */
export function clampWebGLRenderSize(
  targetWidth: number,
  targetHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  const tw = Math.max(1, Math.round(targetWidth));
  const th = Math.max(1, Math.round(targetHeight));
  const mw = Math.max(1, Math.floor(maxWidth));
  const mh = Math.max(1, Math.floor(maxHeight));

  const scale = Math.min(1, mw / tw, mh / th);
  return {
    width: Math.max(1, Math.round(tw * scale)),
    height: Math.max(1, Math.round(th * scale)),
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface MockupCompositeOptions {
  resolution: ExportResolutionId;
  format: ExportFormat;
  quality: number;
  includeMockup: boolean;
  mockupSide: 'left' | 'right';
  mockupSplit: number;
  mockupShowText: boolean;
  background: string;
}

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif';

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
  align: 'left' | 'center' | 'right'
): void {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) +
    Math.max(0, chars.length - 1) * letterSpacingPx;

  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  else if (align === 'right') cursorX = x - totalWidth;

  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + letterSpacingPx;
  }
}

/**
 * Composites a rendered LightTrail frame with optional split-screen Mockup
 * typography and encodes it into a PNG, WebP, or JPG Blob at exact target resolution.
 */
export async function composeAndEncodeExport(
  trailSource: HTMLCanvasElement,
  options: MockupCompositeOptions
): Promise<{ blob: Blob; filename: string; width: number; height: number }> {
  const preset = getExportResolution(options.resolution);
  const layout = computeExportLayout({
    width: preset.width,
    height: preset.height,
    includeMockup: options.includeMockup,
    mockupSide: options.mockupSide,
    mockupSplit: options.mockupSplit,
  });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = layout.width;
  outCanvas.height = layout.height;

  const ctx = outCanvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('2D canvas context unavailable for export.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Fill base background (important for JPEG / non-alpha formats)
  ctx.fillStyle = options.background || '#0e0908';
  ctx.fillRect(0, 0, layout.width, layout.height);

  // Draw the high-resolution WebGL LightTrail frame into its exact target rect
  const { trailRect, editorialRect } = layout;
  ctx.drawImage(
    trailSource,
    0,
    0,
    trailSource.width,
    trailSource.height,
    trailRect.x,
    trailRect.y,
    trailRect.width,
    trailRect.height
  );

  // Scale typography cleanly relative to a 900px reference viewport height
  const s = layout.height / 900;

  if (options.includeMockup && options.mockupShowText) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(trailRect.x, trailRect.y, trailRect.width, trailRect.height);
    ctx.clip();

    const pad = 40 * s;
    const isLeft = options.mockupSide === 'left';
    const cornerX = isLeft ? trailRect.x + pad : trailRect.x + trailRect.width - pad;
    const cornerAlign = isLeft ? 'left' : 'right';

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.textBaseline = 'top';
    const metaSize = 10 * s;
    ctx.font = `400 ${metaSize}px ${FONT_STACK}`;
    drawTrackedText(ctx, 'CREATIVE DEV', cornerX, trailRect.y + pad, metaSize * 0.22, cornerAlign);
    drawTrackedText(
      ctx,
      'ARCHIVE',
      cornerX,
      trailRect.y + pad + metaSize * 1.6,
      metaSize * 0.22,
      cornerAlign
    );

    // Bottom centered overlay headline + divider + signature
    const centerX = trailRect.x + trailRect.width / 2;
    const bottomPad = 52 * s;
    const subSize = 9 * s;
    const titleSize = Math.min(58 * s, Math.max(35 * s, layout.width * 0.038));

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textBaseline = 'bottom';
    ctx.font = `400 ${subSize}px ${FONT_STACK}`;
    const sigY = trailRect.y + trailRect.height - bottomPad;
    drawTrackedText(ctx, 'NORMAN—VAJDA', centerX, sigY, subSize * 0.22, 'center');

    const lineY = sigY - subSize - 14 * s;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(centerX - 12 * s, lineY, 24 * s, Math.max(1, 1 * s));

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'center';
    ctx.font = `200 ${titleSize}px ${FONT_STACK}`;
    ctx.fillText('Recreated', centerX, lineY - 14 * s);

    ctx.restore();
  }

  if (options.includeMockup && editorialRect) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(editorialRect.x, editorialRect.y, editorialRect.width, editorialRect.height);
    ctx.clip();

    // Pure white editorial half
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(editorialRect.x, editorialRect.y, editorialRect.width, editorialRect.height);

    const padX = 44 * s;
    const padY = 44 * s;

    // Top-left display title: Recreated
    const displaySize = Math.min(66 * s, Math.max(36 * s, layout.width * 0.041));
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `300 ${displaySize}px ${FONT_STACK}`;
    ctx.fillText('Recreated', editorialRect.x + padX, editorialRect.y + padY);

    // Left-edge vertical rotated label: CREATIVE DEV
    ctx.save();
    const labelSize = 9 * s;
    ctx.translate(editorialRect.x + 28 * s, editorialRect.y + editorialRect.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#404040';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${labelSize}px ${FONT_STACK}`;
    drawTrackedText(ctx, 'CREATIVE DEV', 0, 0, labelSize * 0.24, 'center');
    ctx.restore();

    // Bottom-right signature: Norman—Vajda (no black dot)
    const sigSize = Math.min(31 * s, Math.max(22 * s, layout.width * 0.021));
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'right';
    ctx.font = `400 ${sigSize}px ${FONT_STACK}`;
    ctx.fillText(
      'Norman—Vajda',
      editorialRect.x + editorialRect.width - (padX + 32 * s),
      editorialRect.y + editorialRect.height - (padY + 8 * s)
    );

    ctx.restore();
  }

  const mimeType = getExportMimeType(options.format);
  const clampedQuality = Math.max(0.5, Math.min(1, options.quality));

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error(`Browser failed to encode ${options.format.toUpperCase()} image.`));
      },
      mimeType,
      options.format === 'png' ? undefined : clampedQuality
    );
  });

  // Free backing store immediately
  outCanvas.width = 0;
  outCanvas.height = 0;

  return {
    blob,
    filename: buildExportFilename(options.resolution, options.format, options.includeMockup),
    width: layout.width,
    height: layout.height,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
