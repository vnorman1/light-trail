import React, { useState } from 'react';
import { Check, Download, Loader2 } from 'lucide-react';
import {
  EXPORT_FORMATS,
  EXPORT_RESOLUTIONS,
  type ExportFormat,
  type ExportResolutionId,
  formatFileSize,
  getExportResolution,
} from '../utils/canvas-export';

export interface ExportRequest {
  format: ExportFormat;
  resolution: ExportResolutionId;
  includeMockup: boolean;
  quality: number;
}

export interface ExportResultSummary {
  filename: string;
  width: number;
  height: number;
  bytes: number;
}

export interface ExportTabProps {
  defaultIncludeMockup: boolean;
  mockupSide: 'left' | 'right';
  mockupSplit: number;
  mockupShowText: boolean;
  onExport: (request: ExportRequest) => Promise<ExportResultSummary>;
}

const DEFAULT_QUALITY = 0.95;

export const ExportTab: React.FC<ExportTabProps> = ({
  defaultIncludeMockup,
  mockupSide,
  mockupSplit,
  mockupShowText,
  onExport,
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [resolution, setResolution] = useState<ExportResolutionId>('4k');
  const [includeMockup, setIncludeMockup] = useState<boolean>(defaultIncludeMockup);
  const [quality, setQuality] = useState<number>(DEFAULT_QUALITY);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [lastExport, setLastExport] = useState<ExportResultSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activePreset = getExportResolution(resolution);
  const activeFormat = EXPORT_FORMATS.find((f) => f.id === format) ?? EXPORT_FORMATS[0];
  const qualityPct = Math.round(((quality - 0.5) / 0.5) * 100);

  const handleRunExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorMessage(null);
    setLastExport(null);

    try {
      // Yield one frame so the button loading state paints cleanly before heavy 6K/8K encoding
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const result = await onExport({
        format,
        resolution,
        includeMockup,
        quality,
      });
      setLastExport(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Export failed. Try a lower resolution.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="export-tab">
      {/* Format */}
      <div className="space-y-2">
        <div className="text-[11px] font-medium tracking-[0.06em] text-neutral-500 uppercase">
          Format
        </div>
        <div
          role="group"
          aria-label="Export file format"
          className="grid grid-cols-3 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
        >
          {EXPORT_FORMATS.map((fmt) => {
            const selected = format === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setFormat(fmt.id);
                  setLastExport(null);
                  setErrorMessage(null);
                }}
                className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
                  selected
                    ? 'bg-white text-black'
                    : 'text-neutral-400 hover:text-neutral-100'
                }`}
              >
                {fmt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Resolution */}
      <div className="space-y-2 border-t border-neutral-800/90 pt-3">
        <div className="text-[11px] font-medium tracking-[0.06em] text-neutral-500 uppercase">
          Resolution
        </div>
        <div
          role="group"
          aria-label="Export resolution"
          className="grid grid-cols-2 gap-1.5"
        >
          {EXPORT_RESOLUTIONS.map((res) => {
            const selected = resolution === res.id;
            return (
              <button
                key={res.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setResolution(res.id);
                  setLastExport(null);
                  setErrorMessage(null);
                }}
                className={`flex flex-col items-start rounded-md border px-2.5 py-2 text-left transition-colors ${
                  selected
                    ? 'border-white bg-white text-black'
                    : 'border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-neutral-700 hover:bg-neutral-800'
                }`}
              >
                <span className="text-[12px] font-semibold leading-tight">
                  {res.label}
                </span>
                <span
                  className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                    selected ? 'text-neutral-700' : 'text-neutral-500'
                  }`}
                >
                  {res.dimensionsLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Canvas only vs With Mockup */}
      <div className="space-y-2 border-t border-neutral-800/90 pt-3">
        <div className="text-[11px] font-medium tracking-[0.06em] text-neutral-500 uppercase">
          Composition
        </div>
        <div
          role="group"
          aria-label="Export composition"
          className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
        >
          <button
            type="button"
            aria-pressed={!includeMockup}
            onClick={() => {
              setIncludeMockup(false);
              setLastExport(null);
            }}
            className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
              !includeMockup
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:text-neutral-100'
            }`}
          >
            Canvas only
          </button>
          <button
            type="button"
            aria-pressed={includeMockup}
            onClick={() => {
              setIncludeMockup(true);
              setLastExport(null);
            }}
            className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
              includeMockup
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:text-neutral-100'
            }`}
          >
            With Mockup
          </button>
        </div>

        {includeMockup && (
          <p className="font-mono text-[10px] text-neutral-500">
            {mockupSide === 'left' ? 'Left' : 'Right'} trail ({Math.round(mockupSplit)}%) ·
            Overlay {mockupShowText ? 'ON' : 'OFF'}
          </p>
        )}
      </div>

      {/* Quality slider (lossy formats only: WEBP / JPG) */}
      {activeFormat.lossy && (
        <div className="space-y-2 border-t border-neutral-800/90 pt-3">
          <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
            <label
              htmlFor="ctrl-export-quality"
              onDoubleClick={(e) => {
                e.preventDefault();
                setQuality(DEFAULT_QUALITY);
              }}
              title="Double-click to reset to default"
              className="truncate text-[12px] font-medium text-neutral-400 select-none"
            >
              quality
            </label>
            <div className="relative h-7 w-full overflow-hidden rounded-md bg-neutral-900 ring-1 ring-neutral-800 transition-colors hover:bg-neutral-800/80 focus-within:ring-1 focus-within:ring-neutral-400">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-neutral-700/80"
                style={{ width: `${Math.max(qualityPct, 26)}%` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-center px-2.5 font-mono text-[11px] font-medium tabular-nums text-white"
                style={{ width: `${Math.max(qualityPct, 26)}%` }}
              >
                {Math.round(quality * 100)}%
              </span>
              <input
                id="ctrl-export-quality"
                aria-label="Export image quality"
                type="range"
                min={0.5}
                max={1}
                step={0.01}
                value={quality}
                title="Double-click to reset to default"
                onChange={(e) => setQuality(parseFloat(e.target.value))}
                onDoubleClick={(e) => {
                  e.preventDefault();
                  setQuality(DEFAULT_QUALITY);
                }}
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Primary Export Button */}
      <div className="space-y-2 border-t border-neutral-800/90 pt-3">
        <button
          type="button"
          onClick={handleRunExport}
          disabled={isExporting}
          aria-label={`Export ${activePreset.label} ${activeFormat.label}`}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-white px-3 text-[12px] font-medium text-black transition-colors hover:bg-neutral-200 disabled:cursor-wait disabled:opacity-60"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Rendering {activePreset.label}…</span>
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5" />
              <span>
                Export {activeFormat.label} · {activePreset.label}
              </span>
            </>
          )}
        </button>

        {lastExport && (
          <div
            data-testid="export-status"
            className="flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950 px-2.5 py-2 text-[11px] text-neutral-300"
          >
            <Check className="h-3.5 w-3.5 shrink-0 text-white" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-[10px] text-white">
                {lastExport.filename}
              </div>
              <div className="font-mono text-[10px] text-neutral-500">
                {lastExport.width} × {lastExport.height} · {formatFileSize(lastExport.bytes)}
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-2.5 py-2 text-[11px] text-neutral-200"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
};
