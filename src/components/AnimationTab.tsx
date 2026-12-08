import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_LIGHT_TRAIL_PROPS,
  type LightTrailConfig,
  type LightTrailDirection,
} from '../light-trail';
import {
  DEFAULT_SEQUENCE_SETTINGS,
  GSAP_EASE_OPTIONS,
  type AnimationStep,
  type SequenceSettings,
  serializeGsapSequenceCode,
  summarizeStepChanges,
} from '../utils/animation-sequencer';

interface MiniSliderProps {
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

const MiniSlider = React.memo(function MiniSlider({
  id,
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  onChange,
}: MiniSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const formatted = format ? format(value) : value.toFixed(2);
  const handleDoubleClick = (e: React.MouseEvent) => {
    if (defaultValue === undefined) return;
    e.preventDefault();
    onChange(defaultValue);
  };
  const resetHint =
    defaultValue !== undefined ? 'Double-click to reset to default' : undefined;

  return (
    <div className="grid grid-cols-[100px_1fr] items-center gap-2">
      <label
        htmlFor={id}
        onDoubleClick={handleDoubleClick}
        title={resetHint}
        className="truncate text-[11px] font-medium text-neutral-400 select-none"
      >
        {label}
      </label>
      <div className="relative h-6 w-full overflow-hidden rounded-md bg-neutral-900 ring-1 ring-neutral-800 transition-colors hover:bg-neutral-800/80 focus-within:ring-1 focus-within:ring-neutral-400">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-neutral-700/80"
          style={{ width: `${Math.max(pct, 26)}%` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-center px-2 font-mono text-[10px] font-medium tabular-nums text-white"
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

const EASE_GROUPS: Array<'Smooth' | 'Power' | 'Dramatic' | 'Expressive'> = [
  'Smooth',
  'Power',
  'Dramatic',
  'Expressive',
];

function EaseSelect({
  id,
  ariaLabel,
  value,
  onChange,
}: {
  id: string;
  ariaLabel: string;
  value: string;
  onChange: (ease: string) => void;
}) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-7 w-full rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[11px] font-medium text-neutral-100 focus:border-neutral-500 focus:outline-none"
    >
      {EASE_GROUPS.map((group) => (
        <optgroup key={group} label={group} className="bg-neutral-950 text-neutral-400">
          {GSAP_EASE_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-neutral-900 text-neutral-100">
              {opt.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export interface AnimationTabProps {
  steps: AnimationStep[];
  settings: SequenceSettings;
  isPlaying: boolean;
  activeStepId: string | null;
  activeCycleStep: number;
  totalCycleSteps: number;
  onPlay: () => void;
  onStop: () => void;
  onUpdateSettings: (patch: Partial<SequenceSettings>) => void;
  onApplyEaseToAll: (ease: string) => void;
  onCaptureNewStep: () => string;
  onResetSteps: () => void;
  onPreviewStep: (step: AnimationStep) => void;
  onLoadStepToControls: (step: AnimationStep) => void;
  onOverwriteStepFromCurrent: (stepId: string) => void;
  onUpdateStepMeta: (
    stepId: string,
    patch: Partial<Pick<AnimationStep, 'name' | 'duration' | 'hold' | 'ease'>>
  ) => void;
  onUpdateStepConfig: <K extends keyof LightTrailConfig>(
    stepId: string,
    key: K,
    value: LightTrailConfig[K]
  ) => void;
  onMoveStep: (fromIndex: number, toIndex: number) => void;
  onDuplicateStep: (index: number) => string | void;
  onDeleteStep: (stepId: string) => void;
}

export const AnimationTab: React.FC<AnimationTabProps> = ({
  steps,
  settings,
  isPlaying,
  activeStepId,
  activeCycleStep,
  totalCycleSteps,
  onPlay,
  onStop,
  onUpdateSettings,
  onApplyEaseToAll,
  onCaptureNewStep,
  onResetSteps,
  onPreviewStep,
  onLoadStepToControls,
  onOverwriteStepFromCurrent,
  onUpdateStepMeta,
  onUpdateStepConfig,
  onMoveStep,
  onDuplicateStep,
  onDeleteStep,
}) => {
  const [expandedStepId, setExpandedStepId] = useState<string | null>(
    steps[0]?.id ?? null
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const referenceConfig = useMemo(
    () => steps[0]?.config ?? null,
    [steps]
  );

  const handleCopySequence = async () => {
    const code = serializeGsapSequenceCode(steps, settings);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <div className="space-y-3.5" data-testid="animate-tab-panel">
      {/* Primary Transport Row */}
      <div className="space-y-2">
        <div className="grid grid-cols-[1fr_auto_auto] gap-1.5">
          <button
            type="button"
            onClick={isPlaying ? onStop : onPlay}
            disabled={steps.length === 0}
            aria-label={isPlaying ? 'Stop step animation' : 'Play step animation'}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-40 ${
              isPlaying
                ? 'border border-neutral-600 bg-neutral-900 text-white hover:bg-neutral-800'
                : 'bg-white text-black hover:bg-neutral-200'
            }`}
          >
            {isPlaying ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>
                  Stop ({Math.min(activeCycleStep + 1, totalCycleSteps)}/{totalCycleSteps})
                </span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Play Sequence</span>
              </>
            )}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.loop}
            aria-label="Toggle sequence loop"
            title="Loop sequence"
            onClick={() => onUpdateSettings({ loop: !settings.loop })}
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
              settings.loop
                ? 'border-white bg-white text-black'
                : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-100'
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span>Loop</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.yoyo}
            aria-label="Toggle yoyo ping-pong playback"
            title="Ping-pong reverse playback"
            onClick={() => onUpdateSettings({ yoyo: !settings.yoyo })}
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
              settings.yoyo
                ? 'border-white bg-white text-black'
                : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-100'
            }`}
          >
            <ArrowLeftRight className="h-3 w-3" />
            <span>Yoyo</span>
          </button>
        </div>

        {/* Global GSAP Ease + Playback Speed */}
        <div className="space-y-2 rounded-lg border border-neutral-800 bg-neutral-950 p-2.5">
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label
              htmlFor="seq-global-ease"
              className="text-[11px] font-medium text-neutral-400"
            >
              GSAP ease
            </label>
            <div className="flex items-center gap-1.5">
              <EaseSelect
                id="seq-global-ease"
                ariaLabel="Global GSAP ease"
                value={settings.defaultEase}
                onChange={(ease) => onUpdateSettings({ defaultEase: ease })}
              />
              <button
                type="button"
                onClick={() => onApplyEaseToAll(settings.defaultEase)}
                title="Apply this GSAP ease to all steps"
                className="h-7 shrink-0 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[10px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800 whitespace-nowrap"
              >
                All
              </button>
            </div>
          </div>

          <MiniSlider
            id="seq-playback-rate"
            label="playback speed"
            value={settings.playbackRate}
            defaultValue={DEFAULT_SEQUENCE_SETTINGS.playbackRate}
            min={0.25}
            max={3}
            step={0.05}
            format={(v) => `${v.toFixed(2)}x`}
            onChange={(v) => onUpdateSettings({ playbackRate: v })}
          />

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={handleCopySequence}
              disabled={steps.length === 0}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[11px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800 disabled:opacity-40"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3 w-3 text-white" />
                  <span>Copied GSAP</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy GSAP</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetSteps}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[11px] font-medium text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Steps</span>
            </button>
          </div>
        </div>
      </div>

      {/* Step List Header */}
      <div className="flex items-center justify-between border-t border-neutral-800/90 pt-3">
        <span className="text-[11px] font-medium tracking-[0.06em] text-neutral-500 uppercase">
          Steps ({steps.length})
        </span>
        <button
          type="button"
          onClick={() => {
            const newId = onCaptureNewStep();
            if (newId) setExpandedStepId(newId);
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-neutral-800"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Capture Step</span>
        </button>
      </div>

      {/* Step Cards */}
      {steps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-800 bg-neutral-950 p-4 text-center">
          <p className="text-[12px] text-neutral-500">
            No animation steps yet. Adjust settings in Controls and click Capture Step.
          </p>
        </div>
      ) : (
        <div className="space-y-2" data-testid="animation-steps-list">
          {steps.map((step, idx) => {
            const isExpanded = expandedStepId === step.id;
            const isActive = isPlaying && activeStepId === step.id;
            const tags = referenceConfig
              ? summarizeStepChanges(step, referenceConfig)
              : [];

            return (
              <div
                key={step.id}
                data-testid={`animation-step-${idx}`}
                data-active={String(isActive)}
                className={`overflow-hidden rounded-lg border transition-colors ${
                  isActive
                    ? 'border-neutral-400 bg-neutral-900'
                    : 'border-neutral-800 bg-neutral-950'
                }`}
              >
                {/* Step Card Header */}
                <div className="flex items-center gap-1.5 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedStepId((curr) => (curr === step.id ? null : step.id))
                    }
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${step.name}`}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-semibold ${
                        isActive
                          ? 'bg-white text-black'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-medium text-neutral-100">
                          {step.name}
                        </span>
                        {isActive && (
                          <span className="shrink-0 font-mono text-[9px] font-semibold tracking-wider text-white uppercase">
                            live
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-neutral-500">
                        {step.duration.toFixed(2)}s · {step.ease}
                        {step.hold > 0 ? ` · hold ${step.hold.toFixed(2)}s` : ''}
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onPreviewStep(step)}
                    aria-label={`Preview ${step.name}`}
                    title="Preview this step"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Compact summary bar when collapsed */}
                {!isExpanded && tags.length > 0 && (
                  <div className="flex items-center justify-between gap-2 border-t border-neutral-800/80 px-2.5 py-1.5">
                    <span className="truncate font-mono text-[10px] text-neutral-500">
                      {tags.join(' · ')}
                    </span>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {step.config.colors.slice(0, 4).map((hex, cIdx) => (
                        <span
                          key={`${step.id}-c-${cIdx}`}
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Expanded Step Editor */}
                {isExpanded && (
                  <div className="space-y-2.5 border-t border-neutral-800 bg-black/40 px-2.5 py-2.5">
                    {/* Name & Per-Step GSAP Ease */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                      <label
                        htmlFor={`step-name-${step.id}`}
                        className="text-[11px] font-medium text-neutral-400"
                      >
                        step name
                      </label>
                      <input
                        id={`step-name-${step.id}`}
                        aria-label={`Name for step ${idx + 1}`}
                        type="text"
                        value={step.name}
                        onChange={(e) =>
                          onUpdateStepMeta(step.id, { name: e.target.value })
                        }
                        className="h-7 w-full rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[11px] font-medium text-white focus:border-neutral-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                      <label
                        htmlFor={`step-ease-${step.id}`}
                        className="text-[11px] font-medium text-neutral-400"
                      >
                        GSAP ease
                      </label>
                      <EaseSelect
                        id={`step-ease-${step.id}`}
                        ariaLabel={`GSAP ease for ${step.name}`}
                        value={step.ease}
                        onChange={(ease) => onUpdateStepMeta(step.id, { ease })}
                      />
                    </div>

                    <MiniSlider
                      id={`step-dur-${step.id}`}
                      label="duration (s)"
                      value={step.duration}
                      defaultValue={1.2}
                      min={0.1}
                      max={8}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}s`}
                      onChange={(v) => onUpdateStepMeta(step.id, { duration: v })}
                    />

                    <MiniSlider
                      id={`step-hold-${step.id}`}
                      label="hold (s)"
                      value={step.hold}
                      defaultValue={0.25}
                      min={0}
                      max={5}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}s`}
                      onChange={(v) => onUpdateStepMeta(step.id, { hold: v })}
                    />

                    {/* Keyframe Target Overrides */}
                    <div className="space-y-1.5 border-t border-neutral-800/80 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium tracking-wider text-neutral-500 uppercase">
                          Step Targets
                        </span>
                        <div className="flex items-center gap-0.5">
                          {step.config.colors.slice(0, 4).map((hex, cIdx) => (
                            <span
                              key={`${step.id}-exp-c-${cIdx}`}
                              aria-hidden="true"
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/20"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      <MiniSlider
                        id={`step-funnel-${step.id}`}
                        label="invert funnel"
                        value={step.config.invertFunnel}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.invertFunnel}
                        min={0}
                        max={1}
                        step={0.01}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => onUpdateStepConfig(step.id, 'invertFunnel', v)}
                      />
                      <MiniSlider
                        id={`step-ox-${step.id}`}
                        label="offset X"
                        value={step.config.offsetX}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetX}
                        min={-0.5}
                        max={0.5}
                        step={0.01}
                        onChange={(v) => onUpdateStepConfig(step.id, 'offsetX', v)}
                      />
                      <MiniSlider
                        id={`step-oy-${step.id}`}
                        label="offset Y"
                        value={step.config.offsetY}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.offsetY}
                        min={-0.5}
                        max={0.5}
                        step={0.01}
                        onChange={(v) => onUpdateStepConfig(step.id, 'offsetY', v)}
                      />
                      <MiniSlider
                        id={`step-scale-${step.id}`}
                        label="scale"
                        value={step.config.scale}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.scale}
                        min={0.3}
                        max={2.5}
                        step={0.01}
                        format={(v) => `${v.toFixed(2)}x`}
                        onChange={(v) => onUpdateStepConfig(step.id, 'scale', v)}
                      />
                      <MiniSlider
                        id={`step-opacity-${step.id}`}
                        label="curve opacity"
                        value={step.config.opacity}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.opacity}
                        min={0}
                        max={1}
                        step={0.01}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => onUpdateStepConfig(step.id, 'opacity', v)}
                      />
                      <MiniSlider
                        id={`step-flare-${step.id}`}
                        label="flare span"
                        value={step.config.flareSpan}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.flareSpan}
                        min={0}
                        max={2}
                        step={0.01}
                        onChange={(v) => onUpdateStepConfig(step.id, 'flareSpan', v)}
                      />
                      <MiniSlider
                        id={`step-curve-${step.id}`}
                        label="flare curve"
                        value={step.config.flareCurve}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.flareCurve}
                        min={0}
                        max={50}
                        step={0.05}
                        onChange={(v) => onUpdateStepConfig(step.id, 'flareCurve', v)}
                      />
                      <MiniSlider
                        id={`step-angle-${step.id}`}
                        label="angle"
                        value={step.config.angle}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.angle}
                        min={-180}
                        max={180}
                        step={1}
                        format={(v) => `${Math.round(v)}°`}
                        onChange={(v) => onUpdateStepConfig(step.id, 'angle', v)}
                      />
                      <MiniSlider
                        id={`step-speed-${step.id}`}
                        label="speed scale"
                        value={step.config.timeScale}
                        defaultValue={DEFAULT_LIGHT_TRAIL_PROPS.timeScale}
                        min={0}
                        max={4}
                        step={0.05}
                        format={(v) => `${v.toFixed(2)}x`}
                        onChange={(v) => onUpdateStepConfig(step.id, 'timeScale', v)}
                      />

                      <div className="grid grid-cols-[100px_1fr] items-center gap-2 pt-0.5">
                        <span className="text-[11px] font-medium text-neutral-400">
                          flow direction
                        </span>
                        <div className="grid grid-cols-2 gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5">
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
                              onClick={() =>
                                onUpdateStepConfig(step.id, 'runDirection', value)
                              }
                              aria-pressed={step.config.runDirection === value}
                              className={`inline-flex items-center justify-center gap-1 rounded py-0.5 text-[10px] font-medium transition-colors ${
                                step.config.runDirection === value
                                  ? 'bg-white text-black'
                                  : 'text-neutral-400 hover:text-neutral-100'
                              }`}
                            >
                              <Icon className="h-2.5 w-2.5" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Sync with Controls + Order/Copy/Delete */}
                    <div className="space-y-1.5 border-t border-neutral-800/80 pt-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOverwriteStepFromCurrent(step.id)}
                          aria-label={`Capture current controls into ${step.name}`}
                          className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[10px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800"
                        >
                          <Camera className="h-3 w-3" />
                          <span>Capture Current</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadStepToControls(step)}
                          aria-label={`Load ${step.name} into Controls`}
                          className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[10px] font-medium text-neutral-200 transition-colors hover:border-neutral-700 hover:bg-neutral-800"
                        >
                          <Download className="h-3 w-3" />
                          <span>Edit in Controls</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveStep(idx, idx - 1)}
                            aria-label={`Move ${step.name} up`}
                            title="Move up"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === steps.length - 1}
                            onClick={() => onMoveStep(idx, idx + 1)}
                            aria-label={`Move ${step.name} down`}
                            title="Move down"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const newId = onDuplicateStep(idx);
                              if (newId) setExpandedStepId(newId);
                            }}
                            aria-label={`Duplicate ${step.name}`}
                            title="Duplicate step"
                            className="inline-flex h-6 items-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[10px] font-medium text-neutral-300 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-white"
                          >
                            <Copy className="h-2.5 w-2.5" />
                            <span>Duplicate</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteStep(step.id)}
                          aria-label={`Delete ${step.name}`}
                          title="Delete step"
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-[10px] font-medium text-neutral-400 transition-colors hover:border-neutral-600 hover:bg-neutral-800 hover:text-white"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
