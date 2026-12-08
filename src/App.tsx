import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Film,
  LayoutPanelLeft,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_LIGHT_TRAIL_PROPS,
  LightTrail,
  type LightTrailConfig,
  type LightTrailDirection,
  type LightTrailHandle,
  type LightTrailMotion,
  type ReducedMotionMode,
  serializeLightTrailJsx,
} from './light-trail';
import { AnimationTab } from './components/AnimationTab';
import {
  ExportTab,
  type ExportRequest,
  type ExportResultSummary,
} from './components/ExportTab';
import {
  DEFAULT_SEQUENCE_SETTINGS,
  type AnimationStep,
  type SequenceSettings,
  cloneLightTrailConfig,
  computeEffectiveHoldMs,
  computeEffectiveStepDuration,
  computePlaybackOrder,
  createDefaultAnimationSteps,
  createStepFromConfig,
  duplicateStep,
  getNextPlaybackCursor,
  reorderSteps,
} from './utils/animation-sequencer';
import {
  type SavedPreset,
  cloneConfig,
  createSavedPreset,
  deleteSavedPreset,
  loadSavedPresets,
  removeGradientStopAt,
  savePresetsToStorage,
  upsertSavedPreset,
} from './utils/preset-storage';
import {
  composeAndEncodeExport,
  computeExportLayout,
  getExportResolution,
  triggerBlobDownload,
} from './utils/canvas-export';

interface ThemePreset {
  id: string;
  name: string;
  background: string;
  colors: string[];
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'solar-oxide',
    name: 'Solar Oxide',
    background: '#0e0908',
    colors: ['#D9481E', '#F7A44C', '#FFF2D6', '#5C190B'],
  },
  {
    id: 'boreal-moss',
    name: 'Boreal Moss',
    background: '#070f0c',
    colors: ['#1E7F5C', '#9CE66B', '#F4FFE0', '#0B3326'],
  },
  {
    id: 'cobalt-ceramic',
    name: 'Cobalt Ceramic',
    background: '#080b14',
    colors: ['#1C4ED8', '#5EEAD4', '#F0FDFA', '#111E47'],
  },
  {
    id: 'crimson-velvet',
    name: 'Crimson Velvet',
    background: '#12070b',
    colors: ['#C81E4C', '#F4978E', '#FFF1EB', '#4A0C22'],
  },
  {
    id: 'acid-gold',
    name: 'Acid Gold',
    background: '#0c0c07',
    colors: ['#B8860B', '#E5F24B', '#FFFCE6', '#3D3106'],
  },
  {
    id: 'terracotta-teal',
    name: 'Terracotta Teal',
    background: '#081012',
    colors: ['#177E89', '#E07A5F', '#FDECD6', '#0A333B'],
  },
  {
    id: 'ultraviolet-sand',
    name: 'Ultraviolet Sand',
    background: '#0d0814',
    colors: ['#7C3AED', '#E8B892', '#FFF4E8', '#2B124C'],
  },
  {
    id: 'liquid-chrome',
    name: 'Liquid Chrome',
    background: '#070708',
    colors: ['#52525B', '#D4D4D8', '#FFFFFF', '#18181B'],
  },
];

const MOTION_OPTIONS: Array<{ value: LightTrailMotion; label: string }> = [
  { value: 'solid-loop', label: 'Solid, colours loop, always lit' },
  { value: 'pulse-chase', label: 'Pulse, chasing light packets' },
  { value: 'wave-drift', label: 'Wave, breathing energy' },
  { value: 'static', label: 'Static, frozen frame' },
];

interface ControlSliderProps {
  id: string;
  label: string;
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (value: number) => void;
}

const ControlSlider = React.memo(function ControlSlider({
  id,
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  onChange,
}: ControlSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const formatted = format ? format(value) : value.toFixed(3);
  const handleDoubleClick = (e: React.MouseEvent) => {
    if (defaultValue === undefined) return;
    e.preventDefault();
    onChange(defaultValue);
  };
  const resetHint =
    defaultValue !== undefined ? 'Double-click to reset to default' : undefined;

  return (
    <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
      <label
        htmlFor={id}
        onDoubleClick={handleDoubleClick}
        title={resetHint}
        className="truncate text-[12px] font-medium text-neutral-400 select-none"
      >
        {label}
      </label>
      <div className="relative h-7 w-full overflow-hidden rounded-md bg-neutral-900 ring-1 ring-neutral-800 transition-colors hover:bg-neutral-800/80 focus-within:ring-1 focus-within:ring-neutral-400">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-neutral-700/80"
          style={{ width: `${Math.max(pct, 26)}%` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-center px-2.5 font-mono text-[11px] font-medium tabular-nums text-white"
          style={{ width: `${Math.max(pct, 26)}%` }}
        >
          {formatted}
        </span>
        <input
          id={id}
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          title={resetHint}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onDoubleClick={handleDoubleClick}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
    </div>
  );
});

interface SectionGroupProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const SectionGroup = React.memo(function SectionGroup({
  title,
  defaultOpen = true,
  children,
}: SectionGroupProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-t border-neutral-800/90 pt-3 first:border-t-0 first:pt-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between py-1 text-left text-[11px] font-medium tracking-[0.06em] text-neutral-500 uppercase transition-colors hover:text-neutral-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 rounded"
      >
        <span>{title}</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-neutral-500" />
        )}
      </button>
      {open && <div className="mt-2.5 space-y-2">{children}</div>}
    </div>
  );
});

interface DemoSpec {
  id: string;
  label: string;
  steps: Array<{
    targets: (base: LightTrailConfig) => Partial<LightTrailConfig>;
    duration: number;
    ease?: string;
    holdMs?: number;
  }>;
}

const GSAP_DEMOS: DemoSpec[] = [
  {
    id: 'funnel-flip',
    label: 'Funnel Flip',
    steps: [
      {
        targets: () => ({
          invertFunnel: 0.5,
        }),
        duration: 0.95,
        ease: 'power2.inOut',
        holdMs: 220,
      },
      {
        targets: (base) => ({
          invertFunnel: base.invertFunnel > 0.5 ? 0 : 1,
        }),
        duration: 1.0,
        ease: 'power3.inOut',
        holdMs: 850,
      },
    ],
  },
  {
    id: 'hourglass-flow',
    label: 'Hourglass Flow',
    steps: [
      {
        targets: (base) => ({
          invertFunnel: 0.5,
          sway: Math.max(0.024, base.sway),
          coreHeat: Math.min(1, base.coreHeat + 0.14),
        }),
        duration: 1.15,
        ease: 'power2.inOut',
        holdMs: 1100,
      },
    ],
  },
  {
    id: 'warp-surge',
    label: 'Warp Surge',
    steps: [
      {
        targets: (base) => ({
          timeScale: 3.5,
          flareSpan: Math.min(2.0, base.flareSpan * 1.25),
          coreHeat: Math.min(1, base.coreHeat + 0.25),
          glow: Math.max(0.34, base.glow),
          runSpeed: Math.min(4.0, base.runSpeed + 0.9),
        }),
        duration: 0.9,
        ease: 'power2.in',
        holdMs: 950,
      },
    ],
  },
  {
    id: 'reverse-drift',
    label: 'Reverse Drift',
    steps: [
      {
        targets: (base) => ({
          runDirection: base.runDirection === 'down' ? 'up' : 'down',
          runSpread: Math.min(0.58, base.runSpread + 0.16),
          bandSkew: -base.bandSkew,
          coreHeat: Math.min(1, base.coreHeat + 0.14),
        }),
        duration: 1.2,
        ease: 'power2.inOut',
        holdMs: 1100,
      },
    ],
  },
  {
    id: 'prism-portal',
    label: 'Prism Portal',
    steps: [
      {
        targets: (base) => ({
          invertFunnel: 0.5,
          count: Math.min(18, Math.max(8, base.count * 1.6)),
          hollow: 0.58,
          angle: base.angle + 18,
          coreHeat: Math.min(1, base.coreHeat + 0.2),
        }),
        duration: 1.15,
        ease: 'power2.inOut',
        holdMs: 950,
      },
    ],
  },
  {
    id: 'color-drift',
    label: 'Color Drift',
    steps: [
      {
        targets: () => ({
          background: '#070f0c',
          colors: ['#1E7F5C', '#9CE66B', '#F4FFE0', '#0B3326'],
        }),
        duration: 1.05,
        ease: 'sine.inOut',
        holdMs: 420,
      },
      {
        targets: () => ({
          background: '#081012',
          colors: ['#177E89', '#E07A5F', '#FDECD6', '#0A333B'],
        }),
        duration: 1.05,
        ease: 'sine.inOut',
        holdMs: 420,
      },
      {
        targets: () => ({
          background: '#12070b',
          colors: ['#C81E4C', '#F4978E', '#FFF1EB', '#4A0C22'],
        }),
        duration: 1.05,
        ease: 'sine.inOut',
        holdMs: 420,
      },
    ],
  },
  {
    id: 'liquid-glass',
    label: 'Liquid Glass',
    steps: [
      {
        targets: (base) => ({
          glass: 0.68,
          air: Math.max(0.24, base.air),
          sway: Math.max(0.032, base.sway),
          timeScale: Math.max(0.35, base.timeScale * 0.65),
        }),
        duration: 1.2,
        ease: 'sine.inOut',
        holdMs: 1150,
      },
    ],
  },
  {
    id: 'apex-sweep',
    label: 'Apex Sweep',
    steps: [
      {
        targets: (base) => ({
          offsetX: Math.max(-0.5, base.offsetX - 0.24),
          angle: base.angle - 16,
        }),
        duration: 0.95,
        ease: 'power2.inOut',
        holdMs: 240,
      },
      {
        targets: (base) => ({
          offsetX: Math.min(0.5, base.offsetX + 0.24),
          angle: base.angle + 16,
        }),
        duration: 1.15,
        ease: 'power2.inOut',
        holdMs: 240,
      },
    ],
  },
  {
    id: 'cinema-intro',
    label: 'Cinema Intro',
    steps: [
      {
        targets: (base) => ({
          scale: Math.max(0.3, base.scale * 0.65),
          flareSpan: Math.max(0.08, base.flareSpan * 0.45),
          gain: Math.max(0.35, base.gain * 0.4),
          coreHeat: 0.25,
        }),
        duration: 0.65,
        ease: 'power2.in',
        holdMs: 200,
      },
      {
        targets: (base) => ({
          scale: Math.min(2.5, base.scale * 1.1),
          flareSpan: Math.min(2.0, base.flareSpan * 1.18),
          gain: Math.min(3.0, base.gain * 1.2),
          coreHeat: Math.min(1, base.coreHeat + 0.24),
          glow: Math.max(0.28, base.glow),
        }),
        duration: 1.35,
        ease: 'power3.out',
        holdMs: 750,
      },
    ],
  },
  {
    id: 'pulse-heartbeat',
    label: 'Pulse Energy',
    steps: [
      {
        targets: (base) => ({
          breathe: 0.92,
          coreHeat: Math.min(1, base.coreHeat + 0.25),
          glow: Math.max(0.42, base.glow),
          blowOut: Math.max(0.2, base.blowOut),
          sway: Math.max(0.026, base.sway),
        }),
        duration: 0.95,
        ease: 'sine.inOut',
        holdMs: 1200,
      },
    ],
  },
];

export default function App() {
  const [config, setConfig] = useState<LightTrailConfig>(DEFAULT_LIGHT_TRAIL_PROPS);
  const [panelOpen, setPanelOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'controls' | 'mockup' | 'animate' | 'export'>('controls');
  const [mockupMode, setMockupMode] = useState<boolean>(false);
  const [mockupSide, setMockupSide] = useState<'left' | 'right'>('left');
  const [mockupSplit, setMockupSplit] = useState<number>(50);
  const [mockupShowText, setMockupShowText] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [activeDemo, setActiveDemo] = useState<string | null>(null);
  const [loopDemo, setLoopDemo] = useState<boolean>(false);
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>(() => loadSavedPresets());
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  // Custom multi-step GSAP animation sequencer state
  const [seqSteps, setSeqSteps] = useState<AnimationStep[]>(() =>
    createDefaultAnimationSteps(DEFAULT_LIGHT_TRAIL_PROPS)
  );
  const [seqSettings, setSeqSettings] = useState<SequenceSettings>(
    DEFAULT_SEQUENCE_SETTINGS
  );
  const [seqPlaying, setSeqPlaying] = useState<boolean>(false);
  const [seqActiveStepId, setSeqActiveStepId] = useState<string | null>(null);
  const [seqCycleCursor, setSeqCycleCursor] = useState<number>(0);

  const trailRef = useRef<LightTrailHandle | null>(null);
  const demoRunIdRef = useRef<number>(0);
  const demoTimerRef = useRef<number | null>(null);
  const loopDemoRef = useRef<boolean>(false);
  loopDemoRef.current = loopDemo;

  const seqRunIdRef = useRef<number>(0);
  const seqTimerRef = useRef<number | null>(null);
  const seqStepsRef = useRef<AnimationStep[]>(seqSteps);
  seqStepsRef.current = seqSteps;
  const seqSettingsRef = useRef<SequenceSettings>(seqSettings);
  seqSettingsRef.current = seqSettings;
  const seqCounterRef = useRef<number>(4);

  const clearDemoTimer = () => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  };

  const clearSeqTimer = () => {
    if (seqTimerRef.current !== null) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
  };

  const stopSequence = (restoreBaseline = false) => {
    seqRunIdRef.current += 1;
    clearSeqTimer();
    setSeqPlaying(false);
    setSeqActiveStepId(null);
    setSeqCycleCursor(0);
    const handle = trailRef.current;
    if (!handle) return;
    handle.killTweens();
    if (restoreBaseline) {
      handle.animateTo(config, { duration: 0.45, ease: 'power2.out' });
    }
  };

  const playSequence = () => {
    const handle = trailRef.current;
    if (!handle || seqStepsRef.current.length === 0) return;

    if (activeDemo) stopDemo(false);
    seqRunIdRef.current += 1;
    const runId = seqRunIdRef.current;
    clearSeqTimer();
    handle.killTweens();
    setSeqPlaying(true);

    const runAtCursor = (cursor: number) => {
      if (seqRunIdRef.current !== runId) return;
      const currentSteps = seqStepsRef.current;
      const currentSettings = seqSettingsRef.current;
      const order = computePlaybackOrder(currentSteps.length, currentSettings.yoyo);
      if (order.length === 0) {
        setSeqPlaying(false);
        setSeqActiveStepId(null);
        return;
      }
      const clampedCursor = cursor % order.length;
      const step = currentSteps[order[clampedCursor]];
      if (!step) {
        setSeqPlaying(false);
        setSeqActiveStepId(null);
        return;
      }

      setSeqCycleCursor(clampedCursor);
      setSeqActiveStepId(step.id);

      const dur = computeEffectiveStepDuration(
        step.duration,
        currentSettings.playbackRate
      );
      handle.animateTo(step.config, {
        duration: dur,
        ease: step.ease,
        onComplete: () => {
          if (seqRunIdRef.current !== runId) return;
          const liveSettings = seqSettingsRef.current;
          const liveOrder = computePlaybackOrder(
            seqStepsRef.current.length,
            liveSettings.yoyo
          );
          const nextCursor = getNextPlaybackCursor(
            clampedCursor,
            liveOrder.length,
            liveSettings.loop
          );
          if (nextCursor === null) {
            setSeqPlaying(false);
            setSeqActiveStepId(null);
            return;
          }
          const holdMs = computeEffectiveHoldMs(step.hold, liveSettings.playbackRate);
          if (holdMs > 0) {
            seqTimerRef.current = window.setTimeout(
              () => runAtCursor(nextCursor),
              holdMs
            );
          } else {
            runAtCursor(nextCursor);
          }
        },
      });
    };

    runAtCursor(0);
  };

  const stopDemo = (restoreBaseline = true) => {
    demoRunIdRef.current += 1;
    clearDemoTimer();
    setActiveDemo(null);
    const handle = trailRef.current;
    if (!handle) return;
    handle.killTweens();
    if (restoreBaseline) {
      handle.animateTo(config, { duration: 0.6, ease: 'power2.out' });
    }
  };

  useEffect(() => {
    return () => {
      demoRunIdRef.current += 1;
      seqRunIdRef.current += 1;
      clearDemoTimer();
      clearSeqTimer();
    };
  }, []);

  const updateProp = <K extends keyof LightTrailConfig>(
    key: K,
    value: LightTrailConfig[K]
  ) => {
    if (activeDemo) stopDemo(false);
    if (seqPlaying) stopSequence(false);
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateColorStop = (index: number, hex: string) => {
    if (activeDemo) stopDemo(false);
    if (seqPlaying) stopSequence(false);
    setConfig((prev) => {
      const next = [...prev.colors];
      next[index] = hex;
      return { ...prev, colors: next };
    });
  };

  const addColorStop = () => {
    if (activeDemo) stopDemo(false);
    setConfig((prev) => {
      if (prev.colors.length >= 8) return prev;
      const paletteCycle = ['#6BA6FF', '#FFC2E2', '#425BFF', '#C4E1FF'];
      const extra = paletteCycle[prev.colors.length % paletteCycle.length];
      return { ...prev, colors: [...prev.colors, extra] };
    });
  };

  const removeColorStopAt = (index: number) => {
    if (activeDemo) stopDemo(false);
    if (seqPlaying) stopSequence(false);
    setConfig((prev) => ({
      ...prev,
      colors: removeGradientStopAt(prev.colors, index),
    }));
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createSavedPreset(presetNameInput, config);
    const next = upsertSavedPreset(savedPresets, created);
    setSavedPresets(next);
    savePresetsToStorage(next);
    setActivePresetId(next[0]?.id ?? created.id);
    setPresetNameInput('');
  };

  const handleApplyPreset = (preset: SavedPreset) => {
    if (activeDemo) stopDemo(false);
    if (seqPlaying) stopSequence(false);
    setConfig(cloneConfig(preset.config));
    setActivePresetId(preset.id);
  };

  const handleUpdatePreset = (preset: SavedPreset) => {
    const updated: SavedPreset = {
      ...preset,
      createdAt: Date.now(),
      config: cloneConfig(config),
    };
    const next = upsertSavedPreset(savedPresets, updated);
    setSavedPresets(next);
    savePresetsToStorage(next);
    setActivePresetId(preset.id);
  };

  const handleDeletePreset = (id: string) => {
    const next = deleteSavedPreset(savedPresets, id);
    setSavedPresets(next);
    savePresetsToStorage(next);
    if (activePresetId === id) setActivePresetId(null);
  };

  const handleReset = () => {
    stopDemo(false);
    stopSequence(false);
    setActivePresetId(null);
    setConfig(DEFAULT_LIGHT_TRAIL_PROPS);
  };

  const handleCopyJsx = async () => {
    const jsx = serializeLightTrailJsx(config);
    try {
      await navigator.clipboard.writeText(jsx);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const runDemo = (demo: DemoSpec) => {
    const handle = trailRef.current;
    if (!handle) return;

    if (seqPlaying) stopSequence(false);
    if (activeDemo === demo.id) {
      stopDemo(true);
      return;
    }

    demoRunIdRef.current += 1;
    const runId = demoRunIdRef.current;
    clearDemoTimer();
    handle.killTweens();
    setActiveDemo(demo.id);

    const baseline: LightTrailConfig = {
      ...config,
      colors: [...config.colors],
    };

    const runStep = (idx: number) => {
      if (demoRunIdRef.current !== runId) return;
      if (idx >= demo.steps.length) {
        handle.animateTo(baseline, {
          duration: 0.95,
          ease: 'power3.out',
          onComplete: () => {
            if (demoRunIdRef.current !== runId) return;
            if (loopDemoRef.current) {
              demoTimerRef.current = window.setTimeout(() => runStep(0), 260);
            } else {
              setActiveDemo(null);
            }
          },
        });
        return;
      }

      const step = demo.steps[idx];
      handle.animateTo(step.targets(baseline), {
        duration: step.duration,
        ease: step.ease ?? 'power2.inOut',
        onComplete: () => {
          if (demoRunIdRef.current !== runId) return;
          const hold = step.holdMs ?? 0;
          if (hold > 0) {
            demoTimerRef.current = window.setTimeout(() => runStep(idx + 1), hold);
          } else {
            runStep(idx + 1);
          }
        },
      });
    };

    runStep(0);
  };

  const gradientBarCss = useMemo(() => {
    const stops = [...config.colors, config.colors[0]].join(', ');
    return `linear-gradient(90deg, ${stops})`;
  }, [config.colors]);

  const applyMockupFraming = (side: 'left' | 'right' = mockupSide) => {
    if (activeDemo) stopDemo(false);
    setConfig((prev) => ({
      ...prev,
      offsetX: side === 'left' ? 0.36 : -0.36,
      offsetY: 0,
    }));
  };

  const handleExportImage = async (
    request: ExportRequest
  ): Promise<ExportResultSummary> => {
    const preset = getExportResolution(request.resolution);
    const layout = computeExportLayout({
      width: preset.width,
      height: preset.height,
      includeMockup: request.includeMockup,
      mockupSide,
      mockupSplit,
    });

    const trailCanvas = trailRef.current?.renderFrameToCanvas(
      layout.trailRect.width,
      layout.trailRect.height
    );
    if (!trailCanvas) {
      throw new Error('WebGL canvas is unavailable for export.');
    }

    try {
      const encoded = await composeAndEncodeExport(trailCanvas, {
        resolution: request.resolution,
        format: request.format,
        quality: request.quality,
        includeMockup: request.includeMockup,
        mockupSide,
        mockupSplit,
        mockupShowText,
        background: config.background,
      });

      triggerBlobDownload(encoded.blob, encoded.filename);
      return {
        filename: encoded.filename,
        width: encoded.width,
        height: encoded.height,
        bytes: encoded.blob.size,
      };
    } finally {
      trailCanvas.width = 0;
      trailCanvas.height = 0;
    }
  };

  return (
    <main
      data-mockup-mode={String(mockupMode)}
      data-mockup-side={mockupSide}
      className={`relative flex h-screen w-screen overflow-hidden ${
        mockupMode ? 'bg-white' : 'bg-[#0e0908]'
      } ${mockupMode && mockupSide === 'right' ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* True half-canvas container in Mockup mode (LightTrail WebGL renders ONLY inside this width!) */}
      <section
        data-testid="light-trail-stage"
        className="relative h-full shrink-0 overflow-hidden"
        style={{ width: mockupMode ? `${mockupSplit}%` : '100%' }}
      >
        <LightTrail
          ref={trailRef}
          background={config.background}
          colors={config.colors}
          offsetX={config.offsetX}
          offsetY={config.offsetY}
          scale={config.scale}
          phaseOffset={config.phaseOffset}
          motion={config.motion}
          baseWidth={config.baseWidth}
          flareSpan={config.flareSpan}
          flareCurve={config.flareCurve}
          invertFunnel={config.invertFunnel}
          opacity={config.opacity}
          count={config.count}
          coreHeat={config.coreHeat}
          strokeWidth={config.strokeWidth}
          outerEdge={config.outerEdge}
          centreSeam={config.centreSeam}
          seamWidth={config.seamWidth}
          bandSkew={config.bandSkew}
          runDirection={config.runDirection}
          runSpeed={config.runSpeed}
          runStretch={config.runStretch}
          runSpread={config.runSpread}
          runJitter={config.runJitter}
          period={config.period}
          hollow={config.hollow}
          angle={config.angle}
          grain={config.grain}
          gain={config.gain}
          blur={config.blur}
          clipBlur={config.clipBlur}
          edgeSoftness={config.edgeSoftness}
          glow={config.glow}
          blowOut={config.blowOut}
          sway={config.sway}
          dither={config.dither}
          ditherPixelSize={config.ditherPixelSize}
          ditherGap={config.ditherGap}
          glass={config.glass}
          air={config.air}
          lightness={config.lightness}
          contrast={config.contrast}
          saturation={config.saturation}
          breathe={config.breathe}
          paused={config.paused}
          timeScale={config.timeScale}
          reducedMotion={config.reducedMotion}
          reducedMotionSpeed={config.reducedMotionSpeed}
          transitionDuration={config.transitionDuration}
          className="h-full w-full"
        />

        {/* Editorial dark-panel typography overlay (Mockup mode only) */}
        {mockupMode && mockupShowText && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-8 sm:p-10 select-none">
            <div
              className={`flex ${
                mockupSide === 'left' ? 'justify-start text-left' : 'justify-end text-right'
              }`}
            >
              <div className="text-[10px] font-normal tracking-[0.22em] leading-[1.6] text-white/90 uppercase">
                <div>CREATIVE DEV</div>
                <div>ARCHIVE</div>
              </div>
            </div>

            <div className="mb-3 flex flex-col items-center text-center">
              <div className="text-[clamp(2.2rem,3.8vw,3.6rem)] font-extralight leading-[1.03] tracking-[-0.03em] text-white">
                <div>Recreated</div>
              </div>
              <div className="my-3.5 h-px w-6 bg-white/70" />
              <p className="text-[9px] font-normal tracking-[0.22em] text-white/85 uppercase">
                NORMAN—VAJDA
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Editorial white panel (mounted ONLY in Mockup mode — never overlaps the WebGL canvas!) */}
      {mockupMode && (
        <section
          data-testid="mockup-editorial-panel"
          className="relative flex h-full min-w-0 flex-1 flex-col justify-between overflow-hidden bg-white px-8 py-9 text-black sm:px-11 sm:py-11 select-none"
        >
          <div>
            <h2 className="text-[clamp(2.2rem,4.1vw,4.15rem)] font-light leading-[1.02] tracking-[-0.04em] text-black whitespace-nowrap">
              Recreated
            </h2>
          </div>

          {/* Left-edge rotated vertical label */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 -rotate-90 origin-center text-[9px] font-medium tracking-[0.24em] text-neutral-700 uppercase whitespace-nowrap"
          >
            Creative Dev
          </div>

          <div className="mb-2 flex justify-end pr-4 sm:pr-8">
            <div className="text-[clamp(1.35rem,2.1vw,1.95rem)] leading-[1.16] tracking-[-0.02em] text-black font-normal">
              Norman—Vajda
            </div>
          </div>
        </section>
      )}

      {/* Collapsible Floating Popover Control Panel */}
      <div className="pointer-events-none fixed top-4 right-4 z-20 flex flex-col items-end">
        {!panelOpen ? (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            aria-expanded={false}
            aria-controls="light-trail-controls-popover"
            className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-800 bg-[#0a0a0a]/95 px-3.5 text-[13px] font-medium text-neutral-100 shadow-lg transition-colors hover:border-neutral-700 hover:bg-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4 text-neutral-400" />
            <span>Controls</span>
          </button>
        ) : (
          <aside
            id="light-trail-controls-popover"
            aria-label="Light Trail Controls"
            className="pointer-events-auto flex max-h-[calc(100vh-2rem)] w-[336px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-neutral-800 bg-[#0a0a0a]/95 text-neutral-100 shadow-2xl"
          >
            {/* Popover Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-neutral-400" />
                <h1 className="text-[13px] font-semibold tracking-tight text-white">
                  Controls
                </h1>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateProp('paused', !config.paused)}
                  aria-label={config.paused ? 'Play animation' : 'Pause animation'}
                  title={config.paused ? 'Play' : 'Pause'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                >
                  {config.paused ? (
                    <Play className="h-3.5 w-3.5" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset to default settings"
                  title="Reset defaults"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyJsx}
                  aria-label="Copy JSX props"
                  title="Copy JSX props"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-white" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>JSX</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Collapse controls"
                  title="Collapse"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Popover Tab Bar: Controls | Mockup | Animate | Export */}
            <div
              role="tablist"
              aria-label="Control panel tabs"
              className="grid shrink-0 grid-cols-4 gap-1 border-b border-neutral-800 bg-neutral-950 px-3 py-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'controls'}
                onClick={() => setActiveTab('controls')}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-medium tracking-wide transition-colors whitespace-nowrap ${
                  activeTab === 'controls'
                    ? 'bg-white text-black'
                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3 shrink-0" />
                <span>Controls</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'mockup'}
                onClick={() => {
                  setActiveTab('mockup');
                  setMockupMode(true);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-medium tracking-wide transition-colors whitespace-nowrap ${
                  activeTab === 'mockup'
                    ? 'bg-white text-black'
                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                }`}
              >
                <LayoutPanelLeft className="h-3 w-3 shrink-0" />
                <span>Mockup</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'animate'}
                onClick={() => setActiveTab('animate')}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-medium tracking-wide transition-colors whitespace-nowrap ${
                  activeTab === 'animate'
                    ? 'bg-white text-black'
                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                }`}
              >
                <Film className="h-3 w-3 shrink-0" />
                <span>Animate</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'export'}
                onClick={() => setActiveTab('export')}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-medium tracking-wide transition-colors whitespace-nowrap ${
                  activeTab === 'export'
                    ? 'bg-white text-black'
                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                }`}
              >
                <Download className="h-3 w-3 shrink-0" />
                <span>Export</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="lt-scroll flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
              {activeTab === 'export' ? (
                <ExportTab
                  defaultIncludeMockup={mockupMode}
                  mockupSide={mockupSide}
                  mockupSplit={mockupSplit}
                  mockupShowText={mockupShowText}
                  onExport={handleExportImage}
                />
              ) : activeTab === 'animate' ? (
                <AnimationTab
                  steps={seqSteps}
                  settings={seqSettings}
                  isPlaying={seqPlaying}
                  activeStepId={seqActiveStepId}
                  activeCycleStep={seqCycleCursor}
                  totalCycleSteps={
                    computePlaybackOrder(seqSteps.length, seqSettings.yoyo).length
                  }
                  onPlay={playSequence}
                  onStop={() => stopSequence(false)}
                  onUpdateSettings={(patch) =>
                    setSeqSettings((prev) => ({ ...prev, ...patch }))
                  }
                  onApplyEaseToAll={(ease) =>
                    setSeqSteps((prev) => prev.map((s) => ({ ...s, ease })))
                  }
                  onCaptureNewStep={() => {
                    const num = seqCounterRef.current++;
                    const newStep = createStepFromConfig(
                      config,
                      seqSteps.length + 1,
                      seqSettings.defaultEase,
                      `step-custom-${num}`
                    );
                    setSeqSteps((prev) => [...prev, newStep]);
                    return newStep.id;
                  }}
                  onResetSteps={() => {
                    stopSequence(false);
                    setSeqSteps(createDefaultAnimationSteps(config));
                    setSeqSettings(DEFAULT_SEQUENCE_SETTINGS);
                  }}
                  onPreviewStep={(step) => {
                    stopSequence(false);
                    if (activeDemo) stopDemo(false);
                    trailRef.current?.animateTo(step.config, {
                      duration: 0.55,
                      ease: step.ease,
                    });
                  }}
                  onLoadStepToControls={(step) => {
                    stopSequence(false);
                    if (activeDemo) stopDemo(false);
                    setConfig(cloneLightTrailConfig(step.config));
                    setActiveTab('controls');
                  }}
                  onOverwriteStepFromCurrent={(stepId) => {
                    setSeqSteps((prev) =>
                      prev.map((s) =>
                        s.id === stepId
                          ? { ...s, config: cloneLightTrailConfig(config) }
                          : s
                      )
                    );
                  }}
                  onUpdateStepMeta={(stepId, patch) => {
                    setSeqSteps((prev) =>
                      prev.map((s) => (s.id === stepId ? { ...s, ...patch } : s))
                    );
                  }}
                  onUpdateStepConfig={(stepId, key, value) => {
                    let updatedCfg: LightTrailConfig | null = null;
                    setSeqSteps((prev) =>
                      prev.map((s) => {
                        if (s.id !== stepId) return s;
                        updatedCfg = { ...s.config, [key]: value };
                        return { ...s, config: updatedCfg };
                      })
                    );
                    if (!seqPlaying && updatedCfg) {
                      trailRef.current?.animateTo(updatedCfg, {
                        duration: 0.2,
                        ease: 'power2.out',
                      });
                    }
                  }}
                  onMoveStep={(fromIdx, toIdx) =>
                    setSeqSteps((prev) => reorderSteps(prev, fromIdx, toIdx))
                  }
                  onDuplicateStep={(idx) => {
                    const newId = `step-dup-${seqCounterRef.current++}`;
                    setSeqSteps((prev) => duplicateStep(prev, idx, newId));
                    return newId;
                  }}
                  onDeleteStep={(stepId) => {
                    setSeqSteps((prev) => {
                      const next = prev.filter((s) => s.id !== stepId);
                      if (next.length === 0 && seqPlaying) {
                        stopSequence(false);
                      }
                      return next;
                    });
                  }}
                />
              ) : activeTab === 'mockup' ? (
                <div className="space-y-4">
                  <SectionGroup title="Mockup Layout" defaultOpen={true}>
                    <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                      <span className="text-[12px] font-medium text-neutral-400">
                        stage view
                      </span>
                      <div
                        role="group"
                        aria-label="Stage view mode"
                        className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => setMockupMode(true)}
                          aria-pressed={mockupMode}
                          className={`rounded py-1 text-[11px] font-medium transition-colors ${
                            mockupMode
                              ? 'bg-white text-black'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          Mockup
                        </button>
                        <button
                          type="button"
                          onClick={() => setMockupMode(false)}
                          aria-pressed={!mockupMode}
                          className={`rounded py-1 text-[11px] font-medium transition-colors ${
                            !mockupMode
                              ? 'bg-white text-black'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          Fullscreen
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                      <span className="text-[12px] font-medium text-neutral-400">
                        trail side
                      </span>
                      <div
                        role="group"
                        aria-label="LightTrail mockup side"
                        className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMockupMode(true);
                            setMockupSide('left');
                          }}
                          aria-pressed={mockupSide === 'left'}
                          className={`rounded py-1 text-[11px] font-medium transition-colors ${
                            mockupSide === 'left'
                              ? 'bg-white text-black'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          Left half
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMockupMode(true);
                            setMockupSide('right');
                          }}
                          aria-pressed={mockupSide === 'right'}
                          className={`rounded py-1 text-[11px] font-medium transition-colors ${
                            mockupSide === 'right'
                              ? 'bg-white text-black'
                              : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          Right half
                        </button>
                      </div>
                    </div>

                    <ControlSlider
                      id="ctrl-mockup-split"
                      label="canvas width"
                      value={mockupSplit}
                      defaultValue={50}
                      min={30}
                      max={70}
                      step={1}
                      format={(v) => `${Math.round(v)}%`}
                      onChange={(v) => {
                        setMockupMode(true);
                        setMockupSplit(v);
                      }}
                    />

                    <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                      <span className="text-[12px] font-medium text-neutral-400">
                        overlay text
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mockupShowText}
                        onClick={() => setMockupShowText((v) => !v)}
                        className={`flex h-7 w-full items-center justify-between rounded-md border px-3 text-[11px] font-medium transition-colors ${
                          mockupShowText
                            ? 'border-white bg-white text-black'
                            : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-100'
                        }`}
                      >
                        <span>{mockupShowText ? 'Visible' : 'Hidden'}</span>
                        <span className="font-mono text-[10px] opacity-80">
                          {mockupShowText ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => applyMockupFraming(mockupSide)}
                        className="inline-flex items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-[11px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800"
                      >
                        Edge Framing
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('controls')}
                        className="inline-flex items-center justify-center rounded-md bg-white px-2.5 py-1.5 text-[11px] font-medium text-black transition-colors hover:bg-neutral-200"
                      >
                        All Controls →
                      </button>
                    </div>
                  </SectionGroup>

                  <SectionGroup title="Quick Play" defaultOpen={true}>
                    <ControlSlider
                      id="ctrl-mockup-invert"
                      label="invert funnel"
                      value={config.invertFunnel}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.invertFunnel}
                      min={0}
                      max={1}
                      step={0.005}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateProp('invertFunnel', v)}
                    />
                    <ControlSlider
                      id="ctrl-mockup-offset-x"
                      label="offset X"
                      value={config.offsetX}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetX}
                      min={-0.5}
                      max={0.5}
                      step={0.005}
                      onChange={(v) => updateProp('offsetX', v)}
                    />
                    <ControlSlider
                      id="ctrl-mockup-offset-y"
                      label="offset Y"
                      value={config.offsetY}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetY}
                      min={-0.5}
                      max={0.5}
                      step={0.005}
                      onChange={(v) => updateProp('offsetY', v)}
                    />
                    <ControlSlider
                      id="ctrl-mockup-flare"
                      label="flare span"
                      value={config.flareSpan}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.flareSpan}
                      min={0}
                      max={2.0}
                      step={0.005}
                      onChange={(v) => updateProp('flareSpan', v)}
                    />
                    <ControlSlider
                      id="ctrl-mockup-opacity"
                      label="curve opacity"
                      value={config.opacity}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.opacity}
                      min={0}
                      max={1}
                      step={0.01}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateProp('opacity', v)}
                    />
                    <ControlSlider
                      id="ctrl-mockup-scale"
                      label="scale"
                      value={config.scale}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.scale}
                      min={0.3}
                      max={2.5}
                      step={0.01}
                      format={(v) => `${v.toFixed(2)}x`}
                      onChange={(v) => updateProp('scale', v)}
                    />
                  </SectionGroup>
                </div>
              ) : (
                <>
              {/* Saved LocalStorage Presets */}
              <SectionGroup
                title={`Saved Presets (${savedPresets.length})`}
                defaultOpen={true}
              >
                <form
                  onSubmit={handleSavePreset}
                  className="flex items-center gap-1.5"
                >
                  <input
                    id="ctrl-preset-name"
                    type="text"
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="Preset name..."
                    aria-label="Preset name"
                    maxLength={48}
                    className="h-7 min-w-0 flex-1 rounded-md border border-neutral-800 bg-neutral-900 px-2.5 text-[11px] text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save current preset"
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-white px-2.5 text-[11px] font-medium text-black transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 whitespace-nowrap"
                  >
                    <Save className="h-3 w-3" />
                    <span>Save</span>
                  </button>
                </form>

                {savedPresets.length === 0 ? (
                  <p className="text-[11px] text-neutral-500">
                    No saved presets yet. Save your current look to browser storage.
                  </p>
                ) : (
                  <div
                    data-testid="saved-presets-list"
                    className="space-y-1.5 pt-0.5"
                  >
                    {savedPresets.map((preset) => {
                      const isSelected = activePresetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 transition-colors ${
                            isSelected
                              ? 'border-neutral-500 bg-neutral-900'
                              : 'border-neutral-800 bg-neutral-950 hover:border-neutral-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleApplyPreset(preset)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span className="flex shrink-0 items-center gap-0.5">
                              {preset.config.colors.slice(0, 4).map((hex, cIdx) => (
                                <span
                                  key={`${preset.id}-c-${cIdx}`}
                                  aria-hidden="true"
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white/20"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span className="truncate text-[11px] font-medium text-neutral-100">
                              {preset.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdatePreset(preset)}
                            aria-label={`Update preset ${preset.name}`}
                            title="Overwrite with current settings"
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
                          >
                            <Save className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            aria-label={`Delete preset ${preset.name}`}
                            title="Delete preset"
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </SectionGroup>

              {/* GSAP & Motion Controls */}
              <SectionGroup title="GSAP & Motion" defaultOpen={true}>
                <ControlSlider
                  id="ctrl-time-scale"
                  label="speed scale"
                  value={config.timeScale}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.timeScale}
                  min={0}
                  max={4}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}x`}
                  onChange={(v) => updateProp('timeScale', v)}
                />

                <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                  <span className="text-[12px] font-medium text-neutral-400">
                    flow direction
                  </span>
                  <div
                    role="group"
                    aria-label="Gradient flow direction"
                    className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
                  >
                    {(
                      [
                        { value: 'down', label: 'Down', Icon: ArrowDown },
                        { value: 'up', label: 'Up', Icon: ArrowUp },
                      ] as Array<{
                        value: LightTrailDirection;
                        label: string;
                        Icon: typeof ArrowDown;
                      }>
                    ).map(({ value, label, Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => updateProp('runDirection', value)}
                        aria-pressed={config.runDirection === value}
                        className={`inline-flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          config.runDirection === value
                            ? 'bg-white text-black'
                            : 'text-neutral-400 hover:text-neutral-100'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                  <span className="text-[12px] font-medium text-neutral-400">
                    reduced motion
                  </span>
                  <div
                    role="group"
                    aria-label="Reduced motion mode"
                    className="grid grid-cols-3 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
                  >
                    {(
                      [
                        { value: 'auto', label: 'Auto' },
                        { value: 'reduce', label: 'On' },
                        { value: 'no-preference', label: 'Off' },
                      ] as Array<{ value: ReducedMotionMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateProp('reducedMotion', opt.value)}
                        aria-pressed={config.reducedMotion === opt.value}
                        className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          config.reducedMotion === opt.value
                            ? 'bg-white text-black'
                            : 'text-neutral-400 hover:text-neutral-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ControlSlider
                  id="ctrl-reduced-speed"
                  label="reduced speed"
                  value={config.reducedMotionSpeed}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.reducedMotionSpeed}
                  min={0}
                  max={0.5}
                  step={0.01}
                  format={(v) => `${v.toFixed(2)}x`}
                  onChange={(v) => updateProp('reducedMotionSpeed', v)}
                />

                <ControlSlider
                  id="ctrl-transition"
                  label="tween (s)"
                  value={config.transitionDuration}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.transitionDuration}
                  min={0}
                  max={2}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}s`}
                  onChange={(v) => updateProp('transitionDuration', v)}
                />
              </SectionGroup>

              {/* Dedicated Collapsible GSAP Animations Menu */}
              <SectionGroup title={`Animations (${GSAP_DEMOS.length})`} defaultOpen={true}>
                <div className="flex items-center justify-between gap-2 pb-0.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={loopDemo}
                    onClick={() => setLoopDemo((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      loopDemo
                        ? 'border-white bg-white text-black'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-100'
                    }`}
                  >
                    <Repeat className="h-3 w-3" />
                    <span>{loopDemo ? 'Loop: ON' : 'Loop: OFF'}</span>
                  </button>
                  {activeDemo && (
                    <button
                      type="button"
                      onClick={() => stopDemo(true)}
                      aria-label="Stop active animation"
                      className="inline-flex items-center gap-1 rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-neutral-800"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {GSAP_DEMOS.map((demo) => {
                    const isRunning = activeDemo === demo.id;
                    return (
                      <button
                        key={demo.id}
                        type="button"
                        onClick={() => runDemo(demo)}
                        aria-pressed={isRunning}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 ${
                          isRunning
                            ? 'border-white bg-white text-black'
                            : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-700 hover:bg-neutral-800 hover:text-white'
                        }`}
                      >
                        <Sparkles
                          className={`h-3 w-3 shrink-0 ${
                            isRunning ? 'text-black' : 'text-neutral-500'
                          }`}
                        />
                        <span className="truncate">{demo.label}</span>
                      </button>
                    );
                  })}
                </div>
              </SectionGroup>

              {/* Position & Offset */}
              <SectionGroup title="Position & Offset" defaultOpen={true}>
                <ControlSlider
                  id="ctrl-invert-funnel"
                  label="invert funnel"
                  value={config.invertFunnel}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.invertFunnel}
                  min={0}
                  max={1}
                  step={0.005}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => updateProp('invertFunnel', v)}
                />
                <ControlSlider
                  id="ctrl-offset-x"
                  label="offset X"
                  value={config.offsetX}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetX}
                  min={-0.5}
                  max={0.5}
                  step={0.005}
                  onChange={(v) => updateProp('offsetX', v)}
                />
                <ControlSlider
                  id="ctrl-offset-y"
                  label="offset Y"
                  value={config.offsetY}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetY}
                  min={-0.5}
                  max={0.5}
                  step={0.005}
                  onChange={(v) => updateProp('offsetY', v)}
                />
                <ControlSlider
                  id="ctrl-scale"
                  label="scale"
                  value={config.scale}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.scale}
                  min={0.3}
                  max={2.5}
                  step={0.01}
                  format={(v) => `${v.toFixed(2)}x`}
                  onChange={(v) => updateProp('scale', v)}
                />
                <ControlSlider
                  id="ctrl-phase-offset"
                  label="phase offset"
                  value={config.phaseOffset}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.phaseOffset}
                  min={-2}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateProp('phaseOffset', v)}
                />
              </SectionGroup>

              {/* Colours & Presets */}
              <SectionGroup title="Gradient Colours" defaultOpen={true}>
                <div className="grid grid-cols-4 gap-2 pb-1">
                  {THEME_PRESETS.map((preset) => {
                    const isActive =
                      config.background.toLowerCase() ===
                        preset.background.toLowerCase() &&
                      config.colors.join(',').toLowerCase() ===
                        preset.colors.join(',').toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={`Apply ${preset.name} palette`}
                        title={preset.name}
                        onClick={() => {
                          if (activeDemo) stopDemo(false);
                          setConfig((prev) => ({
                            ...prev,
                            background: preset.background,
                            colors: [...preset.colors],
                          }));
                        }}
                        className={`h-8 w-full rounded-md transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                          isActive
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0a0a0a]'
                            : 'ring-1 ring-neutral-800'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${preset.colors[0]}, ${preset.colors[1]}, ${preset.colors[2]}, ${preset.colors[3]})`,
                        }}
                      />
                    );
                  })}
                </div>

                {/* Background hex */}
                <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                  <label
                    htmlFor="ctrl-bg-hex"
                    className="text-[12px] font-medium text-neutral-400"
                  >
                    background
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Background colour picker"
                      value={config.background}
                      onChange={(e) => updateProp('background', e.target.value)}
                      className="h-7 w-9 shrink-0 cursor-pointer rounded-md border border-neutral-800 bg-transparent p-0.5"
                    />
                    <input
                      id="ctrl-bg-hex"
                      type="text"
                      value={config.background}
                      onChange={(e) => updateProp('background', e.target.value)}
                      className="h-7 w-full rounded-md border border-neutral-800 bg-neutral-900 px-2 font-mono text-[11px] text-neutral-100 focus:border-neutral-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Gradient stops (individually removable) */}
                <div className="space-y-1.5 pt-1" data-testid="gradient-stops-list">
                  {config.colors.map((hex, idx) => {
                    const role =
                      idx === 0
                        ? 'start'
                        : idx === config.colors.length - 1
                        ? 'end'
                        : 'mid';
                    return (
                      <div
                        key={`stop-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={`Gradient stop ${idx + 1} colour`}
                            value={hex}
                            onChange={(e) => updateColorStop(idx, e.target.value)}
                            className="h-7 w-10 shrink-0 cursor-pointer rounded-md border border-neutral-800 bg-transparent p-0.5"
                          />
                          <input
                            type="text"
                            aria-label={`Gradient stop ${idx + 1} hex`}
                            value={hex.toUpperCase()}
                            onChange={(e) => updateColorStop(idx, e.target.value)}
                            className="h-7 w-24 rounded-md border border-neutral-800 bg-neutral-900 px-2 font-mono text-[11px] text-neutral-100 focus:border-neutral-500 focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-neutral-500">{role}</span>
                          <button
                            type="button"
                            aria-label={`Remove gradient stop ${idx + 1}`}
                            title={
                              config.colors.length <= 2
                                ? 'At least 2 stops required'
                                : `Remove stop ${idx + 1}`
                            }
                            onClick={() => removeColorStopAt(idx)}
                            disabled={config.colors.length <= 2}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Gradient preview bar */}
                <div
                  aria-hidden="true"
                  className="h-5 w-full rounded-md ring-1 ring-neutral-800"
                  style={{ background: gradientBarCss }}
                />

                {/* + Add stop button */}
                <button
                  type="button"
                  aria-label="Add colour stop"
                  onClick={addColorStop}
                  disabled={config.colors.length >= 8}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 text-[12px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add colour stop ({config.colors.length}/8)</span>
                </button>
              </SectionGroup>

              {/* Shape */}
              <SectionGroup title="Shape" defaultOpen={false}>
                <div className="space-y-1">
                  <label
                    htmlFor="ctrl-motion"
                    className="block text-[12px] font-medium text-neutral-400"
                  >
                    motion
                  </label>
                  <select
                    id="ctrl-motion"
                    value={config.motion}
                    onChange={(e) =>
                      updateProp('motion', e.target.value as LightTrailMotion)
                    }
                    className="h-8 w-full rounded-md border border-neutral-800 bg-neutral-900 px-2.5 text-[12px] text-neutral-100 focus:border-neutral-500 focus:outline-none"
                  >
                    {MOTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-neutral-900 text-neutral-100">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <ControlSlider
                  id="ctrl-base-width"
                  label="base width"
                  value={config.baseWidth}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.baseWidth}
                  min={0}
                  max={0.5}
                  step={0.002}
                  onChange={(v) => updateProp('baseWidth', v)}
                />
                <ControlSlider
                  id="ctrl-flare-span"
                  label="flare span"
                  value={config.flareSpan}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.flareSpan}
                  min={0}
                  max={2.0}
                  step={0.005}
                  onChange={(v) => updateProp('flareSpan', v)}
                />
                <ControlSlider
                  id="ctrl-flare-curve"
                  label="flare curve"
                  value={config.flareCurve}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.flareCurve}
                  min={0.0}
                  max={50.0}
                  step={0.05}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateProp('flareCurve', v)}
                />
                <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                  <span className="text-[12px] font-medium text-neutral-400">
                    curve profile
                  </span>
                  <div
                    role="group"
                    aria-label="Curve profile presets"
                    className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => updateProp('flareCurve', 0)}
                      aria-pressed={config.flareCurve <= 0.001}
                      className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        config.flareCurve <= 0.001
                          ? 'bg-white text-black'
                          : 'text-neutral-400 hover:text-neutral-100'
                      }`}
                    >
                      Straight
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateProp(
                          'flareCurve',
                          config.flareCurve <= 0.001
                            ? DEFAULT_LIGHT_TRAIL_PROPS.flareCurve
                            : config.flareCurve
                        )
                      }
                      aria-pressed={config.flareCurve > 0.001}
                      className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        config.flareCurve > 0.001
                          ? 'bg-white text-black'
                          : 'text-neutral-400 hover:text-neutral-100'
                      }`}
                    >
                      Curved
                    </button>
                  </div>
                </div>
                <ControlSlider
                  id="ctrl-curve-opacity"
                  label="curve opacity"
                  value={config.opacity}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.opacity}
                  min={0}
                  max={1}
                  step={0.01}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => updateProp('opacity', v)}
                />
              </SectionGroup>

              {/* Lines */}
              <SectionGroup title="Lines" defaultOpen={false}>
                <ControlSlider
                  id="ctrl-count"
                  label="count"
                  value={config.count}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.count}
                  min={1}
                  max={18}
                  step={0.1}
                  format={(v) => v.toFixed(1)}
                  onChange={(v) => updateProp('count', v)}
                />
                <ControlSlider
                  id="ctrl-core-heat"
                  label="core heat"
                  value={config.coreHeat}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.coreHeat}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('coreHeat', v)}
                />
                <ControlSlider
                  id="ctrl-stroke-width"
                  label="stroke width"
                  value={config.strokeWidth}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.strokeWidth}
                  min={0.01}
                  max={0.6}
                  step={0.005}
                  onChange={(v) => updateProp('strokeWidth', v)}
                />
                <ControlSlider
                  id="ctrl-outer-edge"
                  label="outer edge"
                  value={config.outerEdge}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.outerEdge}
                  min={0}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateProp('outerEdge', v)}
                />
                <ControlSlider
                  id="ctrl-centre-seam"
                  label="centre seam"
                  value={config.centreSeam}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.centreSeam}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('centreSeam', v)}
                />
                <ControlSlider
                  id="ctrl-seam-width"
                  label="seam width"
                  value={config.seamWidth}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.seamWidth}
                  min={0.001}
                  max={0.05}
                  step={0.001}
                  onChange={(v) => updateProp('seamWidth', v)}
                />
                <ControlSlider
                  id="ctrl-band-skew"
                  label="band skew"
                  value={config.bandSkew}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.bandSkew}
                  min={-1.5}
                  max={1.5}
                  step={0.01}
                  onChange={(v) => updateProp('bandSkew', v)}
                />
              </SectionGroup>

              {/* Gradient Run & Timing */}
              <SectionGroup title="Gradient Run & Timing" defaultOpen={false}>
                <ControlSlider
                  id="ctrl-run-speed"
                  label="run speed"
                  value={config.runSpeed}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.runSpeed}
                  min={0}
                  max={4}
                  step={0.01}
                  onChange={(v) => updateProp('runSpeed', v)}
                />
                <ControlSlider
                  id="ctrl-run-stretch"
                  label="run stretch"
                  value={config.runStretch}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.runStretch}
                  min={0.2}
                  max={3}
                  step={0.01}
                  onChange={(v) => updateProp('runStretch', v)}
                />
                <ControlSlider
                  id="ctrl-run-spread"
                  label="run spread"
                  value={config.runSpread}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.runSpread}
                  min={0}
                  max={0.6}
                  step={0.002}
                  onChange={(v) => updateProp('runSpread', v)}
                />
                <ControlSlider
                  id="ctrl-run-jitter"
                  label="run jitter"
                  value={config.runJitter}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.runJitter}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('runJitter', v)}
                />
                <ControlSlider
                  id="ctrl-period"
                  label="period (s)"
                  value={config.period}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.period}
                  min={1}
                  max={12}
                  step={0.01}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateProp('period', v)}
                />
              </SectionGroup>

              {/* Look */}
              <SectionGroup title="Look" defaultOpen={false}>
                <ControlSlider
                  id="ctrl-hollow"
                  label="hollow (outline)"
                  value={config.hollow}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.hollow}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('hollow', v)}
                />
                <ControlSlider
                  id="ctrl-angle"
                  label="angle°"
                  value={config.angle}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.angle}
                  min={-180}
                  max={180}
                  step={1}
                  format={(v) => `${Math.round(v)}°`}
                  onChange={(v) => updateProp('angle', v)}
                />
                <ControlSlider
                  id="ctrl-grain"
                  label="grain"
                  value={config.grain}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.grain}
                  min={0}
                  max={0.25}
                  step={0.002}
                  onChange={(v) => updateProp('grain', v)}
                />
                <ControlSlider
                  id="ctrl-gain"
                  label="gain"
                  value={config.gain}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.gain}
                  min={0.2}
                  max={3}
                  step={0.01}
                  onChange={(v) => updateProp('gain', v)}
                />
                <ControlSlider
                  id="ctrl-blur"
                  label="blur"
                  value={config.blur}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.blur}
                  min={0}
                  max={3}
                  step={0.01}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateProp('blur', v)}
                />
                <div className="grid grid-cols-[112px_1fr] items-center gap-2.5">
                  <span className="text-[12px] font-medium text-neutral-400">
                    clip blur
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.clipBlur}
                    aria-label="Clip blur inside trail edges"
                    onClick={() => updateProp('clipBlur', !config.clipBlur)}
                    className={`flex h-7 w-full items-center justify-between rounded-md border px-3 text-[11px] font-medium transition-colors ${
                      config.clipBlur
                        ? 'border-white bg-white text-black'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-100'
                    }`}
                  >
                    <span>{config.clipBlur ? 'Clipped (no bleed)' : 'Radiate out'}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {config.clipBlur ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>
                <ControlSlider
                  id="ctrl-edge-softness"
                  label="edge softness"
                  value={config.edgeSoftness}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.edgeSoftness}
                  min={0}
                  max={0.3}
                  step={0.005}
                  onChange={(v) => updateProp('edgeSoftness', v)}
                />
                <ControlSlider
                  id="ctrl-glow"
                  label="glow"
                  value={config.glow}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.glow}
                  min={0}
                  max={1.5}
                  step={0.01}
                  onChange={(v) => updateProp('glow', v)}
                />
                <ControlSlider
                  id="ctrl-blow-out"
                  label="blow-out"
                  value={config.blowOut}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.blowOut}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('blowOut', v)}
                />
                <ControlSlider
                  id="ctrl-sway"
                  label="sway"
                  value={config.sway}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.sway}
                  min={0}
                  max={0.15}
                  step={0.001}
                  onChange={(v) => updateProp('sway', v)}
                />
              </SectionGroup>

              {/* Effects */}
              <SectionGroup title="Effects" defaultOpen={false}>
                <ControlSlider
                  id="ctrl-dither"
                  label="dither"
                  value={config.dither}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.dither}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('dither', v)}
                />
                {config.dither > 0.001 && (
                  <div
                    data-testid="dither-subcontrols"
                    className="space-y-2 rounded-md border border-neutral-800 bg-neutral-950 p-2"
                  >
                    <ControlSlider
                      id="ctrl-dither-pixel-size"
                      label="pixel size"
                      value={config.ditherPixelSize}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.ditherPixelSize}
                      min={1}
                      max={32}
                      step={1}
                      format={(v) => `${Math.round(v)}px`}
                      onChange={(v) => updateProp('ditherPixelSize', v)}
                    />
                    <ControlSlider
                      id="ctrl-dither-gap"
                      label="pixel gap"
                      value={config.ditherGap}
                      defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.ditherGap}
                      min={0}
                      max={0.85}
                      step={0.01}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateProp('ditherGap', v)}
                    />
                  </div>
                )}
                <ControlSlider
                  id="ctrl-glass"
                  label="glass"
                  value={config.glass}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.glass}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('glass', v)}
                />
                <ControlSlider
                  id="ctrl-air"
                  label="air"
                  value={config.air}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.air}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('air', v)}
                />
                <ControlSlider
                  id="ctrl-lightness"
                  label="lightness"
                  value={config.lightness}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.lightness}
                  min={-0.5}
                  max={0.5}
                  step={0.005}
                  onChange={(v) => updateProp('lightness', v)}
                />
                <ControlSlider
                  id="ctrl-contrast"
                  label="contrast"
                  value={config.contrast}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.contrast}
                  min={0.2}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateProp('contrast', v)}
                />
                <ControlSlider
                  id="ctrl-saturation"
                  label="saturation"
                  value={config.saturation}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.saturation}
                  min={0}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateProp('saturation', v)}
                />
                <ControlSlider
                  id="ctrl-breathe"
                  label="breathe"
                  value={config.breathe}
                  defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.breathe}
                  min={0}
                  max={1}
                  step={0.005}
                  onChange={(v) => updateProp('breathe', v)}
                />
              </SectionGroup>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
