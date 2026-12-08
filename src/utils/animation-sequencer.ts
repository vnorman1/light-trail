import type { LightTrailConfig } from '../light-trail';

export interface GsapEaseOption {
  value: string;
  label: string;
  group: 'Smooth' | 'Power' | 'Dramatic' | 'Expressive';
}

export const GSAP_EASE_OPTIONS: GsapEaseOption[] = [
  // Smooth
  { value: 'none', label: 'Linear (none)', group: 'Smooth' },
  { value: 'sine.in', label: 'Sine In', group: 'Smooth' },
  { value: 'sine.out', label: 'Sine Out', group: 'Smooth' },
  { value: 'sine.inOut', label: 'Sine InOut', group: 'Smooth' },
  // Power
  { value: 'power1.inOut', label: 'Power1 InOut', group: 'Power' },
  { value: 'power2.in', label: 'Power2 In', group: 'Power' },
  { value: 'power2.out', label: 'Power2 Out', group: 'Power' },
  { value: 'power2.inOut', label: 'Power2 InOut', group: 'Power' },
  { value: 'power3.in', label: 'Power3 In', group: 'Power' },
  { value: 'power3.out', label: 'Power3 Out', group: 'Power' },
  { value: 'power3.inOut', label: 'Power3 InOut', group: 'Power' },
  { value: 'power4.in', label: 'Power4 In', group: 'Power' },
  { value: 'power4.out', label: 'Power4 Out', group: 'Power' },
  { value: 'power4.inOut', label: 'Power4 InOut', group: 'Power' },
  // Dramatic
  { value: 'expo.in', label: 'Expo In', group: 'Dramatic' },
  { value: 'expo.out', label: 'Expo Out', group: 'Dramatic' },
  { value: 'expo.inOut', label: 'Expo InOut', group: 'Dramatic' },
  { value: 'circ.inOut', label: 'Circ InOut', group: 'Dramatic' },
  // Expressive
  { value: 'back.out(1.7)', label: 'Back Out', group: 'Expressive' },
  { value: 'back.inOut(1.7)', label: 'Back InOut', group: 'Expressive' },
  { value: 'elastic.out(1, 0.5)', label: 'Elastic Out', group: 'Expressive' },
  { value: 'bounce.out', label: 'Bounce Out', group: 'Expressive' },
  { value: 'steps(5)', label: 'Steps (5)', group: 'Expressive' },
];

export interface AnimationStep {
  id: string;
  name: string;
  duration: number;
  hold: number;
  ease: string;
  config: LightTrailConfig;
}

export interface SequenceSettings {
  loop: boolean;
  yoyo: boolean;
  playbackRate: number;
  defaultEase: string;
}

export const DEFAULT_SEQUENCE_SETTINGS: SequenceSettings = {
  loop: true,
  yoyo: false,
  playbackRate: 1.0,
  defaultEase: 'power2.inOut',
};

export function cloneLightTrailConfig(cfg: LightTrailConfig): LightTrailConfig {
  return {
    ...cfg,
    colors: [...cfg.colors],
  };
}

export function createStepFromConfig(
  config: LightTrailConfig,
  stepNumber: number,
  ease = DEFAULT_SEQUENCE_SETTINGS.defaultEase,
  id?: string
): AnimationStep {
  return {
    id: id ?? `step-${Date.now()}-${stepNumber}`,
    name: `Step ${stepNumber}`,
    duration: 1.2,
    hold: 0.25,
    ease,
    config: cloneLightTrailConfig(config),
  };
}

export function createDefaultAnimationSteps(base: LightTrailConfig): AnimationStep[] {
  const step1 = cloneLightTrailConfig(base);
  const step2 = cloneLightTrailConfig({
    ...base,
    invertFunnel: 0.5,
    coreHeat: Math.min(1, Number((base.coreHeat + 0.14).toFixed(3))),
    sway: Math.max(0.018, base.sway),
  });
  const step3 = cloneLightTrailConfig({
    ...base,
    invertFunnel: 1.0,
    runDirection: base.runDirection === 'down' ? 'up' : 'down',
  });

  return [
    {
      id: 'seed-step-1',
      name: 'Step 1 · Funnel',
      duration: 1.1,
      hold: 0.35,
      ease: 'power2.inOut',
      config: step1,
    },
    {
      id: 'seed-step-2',
      name: 'Step 2 · Hourglass',
      duration: 1.2,
      hold: 0.35,
      ease: 'power3.inOut',
      config: step2,
    },
    {
      id: 'seed-step-3',
      name: 'Step 3 · Inverted',
      duration: 1.2,
      hold: 0.45,
      ease: 'expo.inOut',
      config: step3,
    },
  ];
}

export function reorderSteps(
  steps: AnimationStep[],
  fromIndex: number,
  toIndex: number
): AnimationStep[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= steps.length ||
    toIndex >= steps.length
  ) {
    return steps;
  }
  const next = [...steps];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function duplicateStep(
  steps: AnimationStep[],
  index: number,
  newId: string
): AnimationStep[] {
  if (index < 0 || index >= steps.length) return steps;
  const source = steps[index];
  const copy: AnimationStep = {
    ...source,
    id: newId,
    name: `${source.name} copy`,
    config: cloneLightTrailConfig(source.config),
  };
  const next = [...steps];
  next.splice(index + 1, 0, copy);
  return next;
}

/**
 * Returns the ordered step indices for one playback cycle.
 * Normal (3 steps): [0, 1, 2]
 * Yoyo   (3 steps): [0, 1, 2, 1] (loops seamlessly back to 0 when loop=true,
 * or finishes cleanly back at step 0 if caller appends return or uses yoyo)
 */
export function computePlaybackOrder(stepCount: number, yoyo: boolean): number[] {
  if (stepCount <= 0) return [];
  if (stepCount === 1) return [0];
  const forward: number[] = [];
  for (let i = 0; i < stepCount; i++) forward.push(i);
  if (!yoyo || stepCount === 2) {
    return forward;
  }
  const backward: number[] = [];
  for (let i = stepCount - 2; i >= 1; i--) backward.push(i);
  return [...forward, ...backward];
}

/**
 * Advances cursor inside a playback order.
 * Returns null when playback completes (non-looping).
 */
export function getNextPlaybackCursor(
  cursor: number,
  orderLength: number,
  loop: boolean
): number | null {
  if (orderLength <= 0) return null;
  const next = cursor + 1;
  if (next < orderLength) return next;
  return loop ? 0 : null;
}

export function computeEffectiveStepDuration(duration: number, playbackRate: number): number {
  const safeDur = Math.max(0.05, Number.isFinite(duration) ? duration : 0.8);
  const safeRate = Math.max(0.1, Number.isFinite(playbackRate) ? playbackRate : 1);
  return Number((safeDur / safeRate).toFixed(4));
}

export function computeEffectiveHoldMs(holdSec: number, playbackRate: number): number {
  const safeHold = Math.max(0, Number.isFinite(holdSec) ? holdSec : 0);
  const safeRate = Math.max(0.1, Number.isFinite(playbackRate) ? playbackRate : 1);
  return Math.round((safeHold / safeRate) * 1000);
}

const DIFF_KEYS: Array<keyof LightTrailConfig> = [
  'background',
  'colors',
  'offsetX',
  'offsetY',
  'scale',
  'phaseOffset',
  'baseWidth',
  'flareSpan',
  'flareCurve',
  'invertFunnel',
  'opacity',
  'count',
  'coreHeat',
  'strokeWidth',
  'outerEdge',
  'centreSeam',
  'seamWidth',
  'bandSkew',
  'runDirection',
  'runSpeed',
  'runStretch',
  'runSpread',
  'runJitter',
  'period',
  'hollow',
  'angle',
  'grain',
  'gain',
  'blur',
  'edgeSoftness',
  'glow',
  'blowOut',
  'sway',
  'dither',
  'ditherPixelSize',
  'ditherGap',
  'glass',
  'air',
  'lightness',
  'contrast',
  'saturation',
  'breathe',
  'timeScale',
];

export function diffLightTrailConfigs(
  base: LightTrailConfig,
  target: LightTrailConfig
): Partial<LightTrailConfig> {
  const diff: Record<string, unknown> = {};
  for (const key of DIFF_KEYS) {
    const a = base[key];
    const b = target[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length || a.some((v, idx) => v.toLowerCase() !== b[idx]?.toLowerCase())) {
        diff[key] = [...b];
      }
    } else if (typeof a === 'number' && typeof b === 'number') {
      if (Math.abs(a - b) > 1e-4) {
        diff[key] = Number(b.toFixed(3));
      }
    } else if (a !== b) {
      diff[key] = b;
    }
  }
  return diff as Partial<LightTrailConfig>;
}

/**
 * Compact visual summary tags for a step card (max 4 chips so cards stay clean).
 */
export function summarizeStepChanges(
  step: AnimationStep,
  reference: LightTrailConfig
): string[] {
  const c = step.config;
  const tags: string[] = [];

  tags.push(`Funnel ${Math.round(c.invertFunnel * 100)}%`);

  if (Math.abs(c.offsetX - reference.offsetX) > 0.005 || Math.abs(c.offsetY - reference.offsetY) > 0.005) {
    tags.push(`Offset ${c.offsetX.toFixed(2)}, ${c.offsetY.toFixed(2)}`);
  }
  if (Math.abs(c.scale - reference.scale) > 0.01) {
    tags.push(`Scale ${c.scale.toFixed(2)}x`);
  }
  if (Math.abs(c.opacity - reference.opacity) > 0.01) {
    tags.push(`Opacity ${Math.round(c.opacity * 100)}%`);
  }
  if (Math.abs(c.flareSpan - reference.flareSpan) > 0.01) {
    tags.push(`Flare ${c.flareSpan.toFixed(2)}`);
  }
  if (Math.abs(c.flareCurve - reference.flareCurve) > 0.02) {
    tags.push(`Curve ${c.flareCurve.toFixed(2)}`);
  }
  if (Math.abs(c.angle - reference.angle) > 0.5) {
    tags.push(`Angle ${Math.round(c.angle)}°`);
  }
  if (Math.abs(c.timeScale - reference.timeScale) > 0.02) {
    tags.push(`Speed ${c.timeScale.toFixed(2)}x`);
  }
  if (c.runDirection !== reference.runDirection) {
    tags.push(`Flow ${c.runDirection === 'up' ? '↑' : '↓'}`);
  }
  if (
    c.background.toLowerCase() !== reference.background.toLowerCase() ||
    c.colors.join(',').toLowerCase() !== reference.colors.join(',').toLowerCase()
  ) {
    tags.push('Palette');
  }

  return tags.slice(0, 4);
}

export function serializeGsapSequenceCode(
  steps: AnimationStep[],
  settings: Pick<SequenceSettings, 'loop' | 'yoyo' | 'playbackRate'>
): string {
  if (steps.length === 0) return '// Add at least 1 step to generate a GSAP sequence.';
  const baseline = steps[0].config;
  const order = computePlaybackOrder(steps.length, settings.yoyo);
  const serializedSteps = order.map((idx) => {
    const step = steps[idx];
    const changed = idx === 0
      ? {
          invertFunnel: Number(step.config.invertFunnel.toFixed(3)),
          offsetX: Number(step.config.offsetX.toFixed(3)),
          offsetY: Number(step.config.offsetY.toFixed(3)),
          scale: Number(step.config.scale.toFixed(3)),
          opacity: Number(step.config.opacity.toFixed(3)),
          flareSpan: Number(step.config.flareSpan.toFixed(3)),
          flareCurve: Number(step.config.flareCurve.toFixed(3)),
        }
      : diffLightTrailConfigs(baseline, step.config);
    const targetObj = Object.keys(changed).length > 0 ? changed : { invertFunnel: Number(step.config.invertFunnel.toFixed(3)) };
    const dur = computeEffectiveStepDuration(step.duration, settings.playbackRate);
    const holdMs = computeEffectiveHoldMs(step.hold, settings.playbackRate);
    return `  { name: ${JSON.stringify(step.name)}, duration: ${dur}, holdMs: ${holdMs}, ease: ${JSON.stringify(step.ease)}, props: ${JSON.stringify(targetObj)} }`;
  });

  return [
    `// Drop into your app alongside <LightTrail ref={trailRef} />`,
    `const steps = [`,
    serializedSteps.join(',\n'),
    `];`,
    ``,
    `let timer: number | null = null;`,
    `let active = true;`,
    `const runStep = (i: number) => {`,
    `  if (!active || !trailRef.current) return;`,
    `  const s = steps[i];`,
    `  trailRef.current.animateTo(s.props, {`,
    `    duration: s.duration,`,
    `    ease: s.ease,`,
    `    onComplete: () => {`,
    `      if (!active) return;`,
    `      const next = i + 1 < steps.length ? i + 1 : ${settings.loop ? '0' : 'null'};`,
    `      if (next === null) return;`,
    `      timer = window.setTimeout(() => runStep(next), s.holdMs);`,
    `    },`,
    `  });`,
    `};`,
    `runStep(0);`,
  ].join('\n');
}
