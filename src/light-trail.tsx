import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import gsap from 'gsap';

/* -------------------------------------------------------------------------- */
/*  Public Types & Defaults (100% self-contained single-file drop-in module)  */
/* -------------------------------------------------------------------------- */

export type LightTrailMotion =
  | 'solid-loop'
  | 'pulse-chase'
  | 'wave-drift'
  | 'static';

export type LightTrailDirection = 'down' | 'up';

export type ReducedMotionMode = 'auto' | 'reduce' | 'no-preference';

export interface LightTrailConfig {
  // Colors
  background: string;
  colors: string[];

  // Position & Transform
  offsetX: number;
  offsetY: number;
  scale: number;
  phaseOffset: number;

  // Shape
  motion: LightTrailMotion;
  baseWidth: number;
  flareSpan: number;
  flareCurve: number;
  /** 0 = normal top-apex funnel, 0.5 = hourglass waist, 1 = inverted bottom-apex funnel */
  invertFunnel: number;
  /** 0..1 opacity of the light-trail curve over the background */
  opacity: number;

  // Lines
  count: number;
  coreHeat: number;
  strokeWidth: number;
  outerEdge: number;
  centreSeam: number;
  seamWidth: number;
  bandSkew: number;

  // Gradient run
  runDirection: LightTrailDirection;
  runSpeed: number;
  runStretch: number;
  runSpread: number;
  runJitter: number;

  // Timing
  period: number;

  // Look
  hollow: number;
  angle: number;
  grain: number;
  gain: number;
  blur: number;
  clipBlur: boolean;
  edgeSoftness: number;
  glow: number;
  blowOut: number;
  sway: number;

  // Effects
  dither: number;
  /** CSS pixel block size when dither > 0 (1..32, default 4) */
  ditherPixelSize: number;
  /** Fractional spacing between dither pixel blocks when dither > 0 (0..0.85, default 0) */
  ditherGap: number;
  glass: number;
  air: number;
  lightness: number;
  contrast: number;
  saturation: number;
  breathe: number;

  // Playback, GSAP & Accessibility
  paused: boolean;
  timeScale: number;
  reducedMotion: ReducedMotionMode;
  reducedMotionSpeed: number;
  transitionDuration: number;
}

export type GsapSource = 'prop' | 'npm';

export interface LightTrailProps extends Partial<LightTrailConfig> {
  /** Optional external scrub progress (0..1 or unbounded) for GSAP ScrollTrigger / timelines */
  progress?: number;
  /** Override the bundled npm `gsap` instance if needed */
  gsapInstance?: GsapLike | null;
  /** Cap device pixel ratio (default 2 on GPU, 1 on software WebGL) */
  maxDpr?: number;
  /** Callback invoked once GSAP (or fallback loop) and WebGL are ready */
  onReady?: (handle: LightTrailHandle) => void;
  className?: string;
  style?: React.CSSProperties;
}

export interface GsapTweenVars {
  duration?: number;
  ease?: string;
  delay?: number;
  repeat?: number;
  yoyo?: boolean;
  overwrite?: boolean | 'auto';
  onUpdate?: () => void;
  onComplete?: () => void;
  [key: string]: unknown;
}

export interface GsapLike {
  to: (target: object, vars: Record<string, unknown>) => { kill?: () => void };
  set: (target: object, vars: Record<string, unknown>) => void;
  killTweensOf: (target: object) => void;
  ticker: {
    add: (fn: (time: number, deltaTime: number, frame: number) => void) => void;
    remove: (fn: (time: number, deltaTime: number, frame: number) => void) => void;
  };
}

export interface LightTrailHandle {
  /** Smoothly animate any subset of numeric/color props via GSAP */
  animateTo: (
    next: Partial<
      Omit<LightTrailConfig, 'motion' | 'paused' | 'reducedMotion' | 'clipBlur' | 'runDirection'> & {
        runDirection?: LightTrailDirection;
      }
    >,
    gsapVars?: GsapTweenVars
  ) => void;
  /** Kill any active imperative/prop GSAP tweens on the internal uniform state */
  killTweens: () => void;
  /** Smoothly tween playback speed multiplier */
  setTimeScale: (scale: number, duration?: number) => void;
  /** Pause playback (idles GPU to 0% when static) */
  pause: () => void;
  /** Resume playback */
  play: () => void;
  /** Scrub timeline phase directly (seconds or normalized progress) */
  setProgress: (value: number | null) => void;
  /** Access live GSAP instance */
  getGsap: () => GsapLike | null;
  /** Direct mutable numeric state object for custom external GSAP timelines */
  getState: () => Record<string, number>;
  /** Render the exact current LightTrail frame at target pixel resolution (1080p / 4K / 6K / 8K) */
  renderFrameToCanvas: (width: number, height: number) => HTMLCanvasElement | null;
}

export const DEFAULT_LIGHT_TRAIL_PROPS: LightTrailConfig = {
  background: '#0e0908',
  colors: ['#D9481E', '#F7A44C', '#FFF2D6', '#5C190B'],

  offsetX: 0.0,
  offsetY: 0.0,
  scale: 1.0,
  phaseOffset: 0.0,

  motion: 'solid-loop',
  baseWidth: 0.0,
  flareSpan: 0.57,
  flareCurve: 1.75,
  invertFunnel: 0.0,
  opacity: 1.0,

  count: 4.3,
  coreHeat: 0.62,
  strokeWidth: 0.12,
  outerEdge: 2.0,
  centreSeam: 0.24,
  seamWidth: 0.005,
  bandSkew: 0.0,

  runDirection: 'down',
  runSpeed: 2.72,
  runStretch: 2.12,
  runSpread: 0.388,
  runJitter: 0.65,

  period: 7.47,

  hollow: 0.0,
  angle: 0,
  grain: 0.03,
  gain: 1.0,
  blur: 0.08,
  clipBlur: true,
  edgeSoftness: 0.0,
  glow: 0.0,
  blowOut: 0.0,
  sway: 0.004,

  dither: 0.0,
  ditherPixelSize: 4,
  ditherGap: 0.0,
  glass: 0.0,
  air: 0.0,
  lightness: 0.0,
  contrast: 1.0,
  saturation: 1.0,
  breathe: 0.0,

  paused: false,
  timeScale: 1.0,
  reducedMotion: 'auto',
  reducedMotionSpeed: 0.0,
  transitionDuration: 0.35,
};

/* -------------------------------------------------------------------------- */
/*  Pure Utility Helpers (exported for unit tests & host-app reuse)           */
/* -------------------------------------------------------------------------- */

export type RgbTuple = [number, number, number];

export function parseHexToRgb(hex: string, fallback: RgbTuple = [0.04, 0.06, 0.19]): RgbTuple {
  if (typeof hex !== 'string') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
    return [r / 255, g / 255, b / 255];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
    return [r / 255, g / 255, b / 255];
  }
  return fallback;
}

export function normalizeGradientStops(colors: string[] | undefined): RgbTuple[] {
  const source =
    Array.isArray(colors) && colors.length >= 2
      ? colors.slice(0, 8)
      : DEFAULT_LIGHT_TRAIL_PROPS.colors;
  return source.map((c) => parseHexToRgb(c, [0.16, 0.42, 1.0]));
}

/**
 * Uniformly transforms normalized canvas UVs into funnel-local coordinates
 * centered around (0.5, 0.5). Preserves scale, baseWidth, flareSpan, and
 * flareCurve identically when flipping invertFunnel between 0 and 1.
 */
export function computeScaledCoords(
  uvX: number,
  uvY: number,
  offsetX: number,
  offsetY: number,
  scale: number
): { cx: number; v: number } {
  const invScale = 1 / Math.max(scale, 0.15);
  const cx = (uvX - 0.5 - offsetX) * invScale;
  const v = (1 - uvY - 0.5 - offsetY) * invScale + 0.5;
  return { cx, v };
}

export function computeFanHalfWidth(
  v: number,
  baseWidth: number,
  flareSpan: number,
  flareCurve: number,
  invertFunnel = 0
): number {
  const vPos = Math.max(0, Math.min(4, v));
  const vInv = Math.max(0, Math.min(4, 1 - v));
  const b = Math.max(0, baseWidth);
  const s = Math.max(0, flareSpan) * 1.4;
  const p = Math.max(0, flareCurve);
  if (p <= 0.0005) {
    return b + s;
  }
  const wNormal = b + s * Math.pow(Math.max(vPos, 0.0001), p);
  const wInverted = b + s * Math.pow(Math.max(vInv, 0.0001), p);
  const inv = Math.max(0, Math.min(1, invertFunnel));
  return wNormal * (1 - inv) + wInverted * inv;
}

/**
 * Computes a strictly monotonic, C1-smooth optical vertical depth across ALL v
 * (including v < 0 and v > 1 when offsetY != 0 or scale < 1), matching the fragment shader.
 * Guarantees ZERO horizontal mirror seam and ZERO frozen stripes past v=0 / v=1.
 */
export function computeOpticalVertical(v: number, invertFunnel: number): number {
  const inv = Math.max(0, Math.min(1, invertFunnel));
  const eps = 0.002;
  const epsPow = Math.pow(eps, 0.86);
  const topCurve =
    v >= 0
      ? Math.pow(v + eps, 0.86) - epsPow
      : -(Math.pow(-v + eps, 0.86) - epsPow);
  const dBot = 1 - v;
  const botCurve =
    dBot >= 0
      ? 1 - (Math.pow(dBot + eps, 0.86) - epsPow)
      : 1 + (Math.pow(-dBot + eps, 0.86) - epsPow);
  return topCurve * (1 - inv) + botCurve * inv;
}

/**
 * Pinch-aware end-cutoff mask matching the fragment shader.
 * Only terminates past v < 0 when the top is a true needle apex (invMorph ≈ 0, baseWidth ≈ 0, flareCurve > 0)
 * and past v > 1 when the bottom is a true needle apex (invMorph ≈ 1, baseWidth ≈ 0, flareCurve > 0).
 * Never slices across an open funnel mouth or a straight parallel beam (flareCurve == 0).
 */
export function computeFunnelEndMask(
  v: number,
  invertFunnel: number,
  baseWidth = 0,
  px = 1 / 1440,
  flareCurve = 1.75
): number {
  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const inv = Math.max(0, Math.min(1, invertFunnel));
  const baseW = Math.max(0, baseWidth);
  const curvePinch = smoothstep(0.02, 0.18, Math.max(0, flareCurve));
  const topCut = smoothstep(-px * 1.5, px * 1.5, v);
  const botCut = smoothstep(-px * 1.5, px * 1.5, 1 - v);
  const topPinch =
    (1 - smoothstep(0.0, 0.015, inv)) *
    (1 - smoothstep(0.0, 0.008, baseW)) *
    curvePinch;
  const botPinch =
    smoothstep(0.985, 1.0, inv) *
    (1 - smoothstep(0.0, 0.008, baseW)) *
    curvePinch;
  const topPart = 1 * (1 - topPinch) + topCut * topPinch;
  const botPart = 1 * (1 - botPinch) + botCut * botPinch;
  return topPart * botPart;
}

/**
 * Evaluates the anti-aliased interior mask of a single dither pixel cell given
 * local cell coordinates [0..1], cell size in screen pixels, and fractional gap [0..0.85].
 * Mirrors the fragment shader pixel-gap mask 1:1.
 */
export function computeDitherCellMask(
  localX: number,
  localY: number,
  cellPx: number,
  gapFrac: number
): number {
  const safeGap = Math.max(0, Math.min(0.85, gapFrac));
  if (safeGap <= 0.001) return 1;
  const safeCell = Math.max(1.5, cellPx);
  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const halfLit = 0.5 * (1 - safeGap);
  const aa = 0.65 / safeCell;
  const mx = 1 - smoothstep(halfLit - aa, halfLit + aa, Math.abs(localX - 0.5));
  const my = 1 - smoothstep(halfLit - aa, halfLit + aa, Math.abs(localY - 0.5));
  return mx * my;
}

/**
 * Smooth optical chevron slant sign aligned with funnel geometry:
 * +1 at normal funnel (^), 0 at hourglass (horizontal wave crests), -1 at inverted funnel (v).
 * Eliminates sideways barber-pole drift while remaining C-infinity seamless.
 */
export function computeOpticalSkewSign(invertFunnel: number): number {
  const inv = Math.max(0, Math.min(1, invertFunnel));
  return 1.0 - 2.0 * inv;
}

/** Compute discrete wedge cell index and local [0..1] coordinate matching O(1) shader */
export function computeWedgeCell(u: number, count: number): { cell: number; localF: number } {
  const c = Math.max(1, count);
  const s = Math.max(0, u) * c + 0.5;
  const cell = Math.floor(s);
  const localF = cell === 0 ? Math.max(0, u) * c : s - cell;
  return { cell, localF };
}

export function resolveEffectiveTimeScale(opts: {
  paused: boolean;
  motion: LightTrailMotion;
  timeScale: number;
  reducedMotion: ReducedMotionMode;
  systemPrefersReducedMotion: boolean;
  reducedMotionSpeed: number;
}): { effectiveTimeScale: number; isReducedMotionActive: boolean } {
  const isReducedMotionActive =
    opts.reducedMotion === 'reduce' ||
    (opts.reducedMotion === 'auto' && opts.systemPrefersReducedMotion);

  if (opts.paused || opts.motion === 'static') {
    return { effectiveTimeScale: 0, isReducedMotionActive };
  }
  if (isReducedMotionActive) {
    return {
      effectiveTimeScale: Math.max(0, opts.reducedMotionSpeed) * Math.max(0, opts.timeScale),
      isReducedMotionActive: true,
    };
  }
  return {
    effectiveTimeScale: Math.max(0, opts.timeScale),
    isReducedMotionActive: false,
  };
}

/**
 * Integrates gradient flow phase and cyclic sway phase incrementally per frame.
 * Prevents sudden phase jumps or strobe flashing when runSpeed, period,
 * timeScale, or runDirection change dynamically (or are tweened by GSAP).
 */
export function advancePhaseState(params: {
  runPhase: number;
  cyclePhase: number;
  dtSec: number;
  effectiveTimeScale: number;
  runSpeed: number;
  period: number;
  runDirection: number;
}): { runPhase: number; cyclePhase: number } {
  const safeDt = Math.max(0, Math.min(params.dtSec, 0.25));
  const safePeriod = Math.max(params.period, 0.25);
  const scale = Math.max(0, params.effectiveTimeScale);
  const dCycle = (safeDt * scale) / safePeriod;
  const dRun = dCycle * Math.max(0, params.runSpeed) * params.runDirection;
  return {
    runPhase: params.runPhase + dRun,
    cyclePhase: params.cyclePhase + dCycle,
  };
}

export function motionModeToIndex(motion: LightTrailMotion): number {
  switch (motion) {
    case 'pulse-chase':
      return 1;
    case 'wave-drift':
      return 2;
    case 'static':
      return 3;
    case 'solid-loop':
    default:
      return 0;
  }
}

export function serializeLightTrailJsx(config: LightTrailConfig): string {
  const colorsLiteral = config.colors.map((c) => `'${c}'`).join(', ');
  return `<LightTrail
  background="${config.background}"
  colors={[${colorsLiteral}]}
  offsetX={${config.offsetX.toFixed(3)}}
  offsetY={${config.offsetY.toFixed(3)}}
  scale={${config.scale.toFixed(3)}}
  phaseOffset={${config.phaseOffset.toFixed(3)}}
  motion="${config.motion}"
  baseWidth={${config.baseWidth.toFixed(3)}}
  flareSpan={${config.flareSpan.toFixed(3)}}
  flareCurve={${config.flareCurve.toFixed(3)}}
  invertFunnel={${config.invertFunnel.toFixed(3)}}
  opacity={${config.opacity.toFixed(3)}}
  count={${config.count.toFixed(1)}}
  coreHeat={${config.coreHeat.toFixed(3)}}
  strokeWidth={${config.strokeWidth.toFixed(3)}}
  outerEdge={${config.outerEdge.toFixed(3)}}
  centreSeam={${config.centreSeam.toFixed(3)}}
  seamWidth={${config.seamWidth.toFixed(3)}}
  bandSkew={${config.bandSkew.toFixed(3)}}
  runDirection="${config.runDirection}"
  runSpeed={${config.runSpeed.toFixed(3)}}
  runStretch={${config.runStretch.toFixed(3)}}
  runSpread={${config.runSpread.toFixed(3)}}
  runJitter={${config.runJitter.toFixed(3)}}
  period={${config.period.toFixed(2)}}
  hollow={${config.hollow.toFixed(3)}}
  angle={${Math.round(config.angle)}}
  grain={${config.grain.toFixed(3)}}
  gain={${config.gain.toFixed(3)}}
  blur={${config.blur.toFixed(3)}}
  clipBlur={${config.clipBlur}}
  edgeSoftness={${config.edgeSoftness.toFixed(3)}}
  glow={${config.glow.toFixed(3)}}
  blowOut={${config.blowOut.toFixed(3)}}
  sway={${config.sway.toFixed(3)}}
  dither={${config.dither.toFixed(3)}}
  ditherPixelSize={${config.ditherPixelSize.toFixed(1)}}
  ditherGap={${config.ditherGap.toFixed(3)}}
  glass={${config.glass.toFixed(3)}}
  air={${config.air.toFixed(3)}}
  lightness={${config.lightness.toFixed(3)}}
  contrast={${config.contrast.toFixed(3)}}
  saturation={${config.saturation.toFixed(3)}}
  breathe={${config.breathe.toFixed(3)}}
  timeScale={${config.timeScale.toFixed(2)}}
  reducedMotion="${config.reducedMotion}"
/>`;
}

/* -------------------------------------------------------------------------- */
/*  GSAP Resolver (NPM Package)                                               */
/* -------------------------------------------------------------------------- */

function isValidGsap(candidate: unknown): candidate is GsapLike {
  if (!candidate || typeof candidate !== 'object') return false;
  const g = candidate as Partial<GsapLike>;
  return typeof g.to === 'function' && Boolean(g.ticker);
}

/**
 * Resolves GSAP: uses explicit `gsapInstance` prop if provided, otherwise the bundled npm `gsap` package.
 */
export function resolveGsapInstance(opts?: {
  gsapInstance?: GsapLike | null;
}): { gsap: GsapLike; source: GsapSource } {
  if (isValidGsap(opts?.gsapInstance)) {
    return { gsap: opts.gsapInstance, source: 'prop' };
  }
  return { gsap: gsap as unknown as GsapLike, source: 'npm' };
}

/**
 * Pure zero-dependency GSAP-compatible ease evaluator used by the built-in tween engine.
 */
export function evaluateEase(easeName: string | undefined, rawT: number): number {
  const t = Math.max(0, Math.min(1, rawT));
  const ease = (easeName || 'power2.out').trim().toLowerCase();
  if (ease === 'none' || ease === 'linear') return t;

  const evalPower = (p: number, dir: string) => {
    if (dir === 'in') return Math.pow(t, p);
    if (dir === 'out') return 1 - Math.pow(1 - t, p);
    return t < 0.5 ? Math.pow(2 * t, p) / 2 : 1 - Math.pow(2 * (1 - t), p) / 2;
  };

  if (ease.startsWith('power1')) return evalPower(2, ease.split('.')[1] || 'out');
  if (ease.startsWith('power2')) return evalPower(3, ease.split('.')[1] || 'out');
  if (ease.startsWith('power3')) return evalPower(4, ease.split('.')[1] || 'out');
  if (ease.startsWith('power4')) return evalPower(5, ease.split('.')[1] || 'out');

  if (ease.startsWith('sine')) {
    const dir = ease.split('.')[1] || 'inOut';
    if (dir === 'in') return 1 - Math.cos((t * Math.PI) / 2);
    if (dir === 'out') return Math.sin((t * Math.PI) / 2);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  if (ease.startsWith('expo')) {
    const dir = ease.split('.')[1] || 'inOut';
    if (t === 0 || t === 1) return t;
    if (dir === 'in') return Math.pow(2, 10 * t - 10);
    if (dir === 'out') return 1 - Math.pow(2, -10 * t);
    return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
  }

  if (ease.startsWith('circ')) {
    const dir = ease.split('.')[1] || 'inOut';
    if (dir === 'in') return 1 - Math.sqrt(Math.max(0, 1 - t * t));
    if (dir === 'out') return Math.sqrt(Math.max(0, 1 - (t - 1) * (t - 1)));
    return t < 0.5
      ? (1 - Math.sqrt(Math.max(0, 1 - Math.pow(2 * t, 2)))) / 2
      : (Math.sqrt(Math.max(0, 1 - Math.pow(-2 * t + 2, 2))) + 1) / 2;
  }

  if (ease.startsWith('back')) {
    const c1 = 1.70158;
    const c2 = c1 * 1.525;
    const c3 = c1 + 1;
    const dir = ease.split('.')[1] || 'out';
    if (dir === 'in') return c3 * t * t * t - c1 * t * t;
    if (dir === 'out') return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    return t < 0.5
      ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
      : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
  }

  if (ease.startsWith('elastic')) {
    if (t === 0 || t === 1) return t;
    const dir = ease.split('.')[1] || 'out';
    if (dir === 'inout') {
      const c5 = (2 * Math.PI) / 4.5;
      return t < 0.5
        ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * c5)) / 2
        : (Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * c5)) / 2 + 1;
    }
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  }

  if (ease.startsWith('bounce')) {
    const n1 = 7.5625;
    const d1 = 2.75;
    let x = t;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }

  return evalPower(3, 'out');
}

/* -------------------------------------------------------------------------- */
/*  O(1) Analytic Zero-Loop WebGL Shaders (Razor-Crisp Comb-Fan 1:1 Match)    */
/* -------------------------------------------------------------------------- */

const VERTEX_SHADER_SRC = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

// Dynamic per-frame uniforms (only 3 uploaded on steady animated frames)
uniform float uRunPhase;
uniform float uCyclePhase;
uniform vec2 uBreatheVec;      // (breatheScale, breatheLight)

// Packed frame-invariant geometry, colour & look uniforms (dirty-checked on CPU)
uniform vec2 uInvResolution;
uniform vec2 uAspectVec;       // (aspect, 1.0 / aspect)
uniform vec4 uTransform;       // (offsetX, offsetY, invScale, px)
uniform vec3 uAngleVec;        // (cosA, sinA, hasAngle)
uniform vec4 uShapeParams;     // (baseW, spanW, curveP, invMorph)
uniform vec4 uPinchWeights;    // (topPinch, botPinch, topApexWeight, botApexWeight)

uniform vec3 uBackground;
uniform vec3 uColors[8];
uniform int uColorCount;
uniform vec3 uDeepStop;        // lastStop * 0.62
uniform vec3 uSeamTint;        // mix(lastStop, firstStop, 0.35) * 0.72

uniform vec4 uLineParams;      // (countClamped, crossBlur, coreHeat, strokeWidth)
uniform vec4 uEdgeParams;      // (outerEdge, centreSeam, seamW, bandSkew)
uniform vec4 uRunParams;       // (vCycles, runSpread, runJitter, phaseOffset)
uniform vec4 uLookParams;      // (motionMode, hollow, gain, blurSmooth)
uniform vec4 uBlurGlowParams;  // (outerFeather, clipBlur, glow, blowOut)
uniform vec4 uEffectParams;    // (edgeSoftness, sway, dither, glass)
uniform vec4 uColorGradeParams;// (air, lightness, contrast, saturation)
uniform vec3 uGrainBlur;       // (grain, blur, curveOpacity)
uniform vec2 uDitherParams;    // (ditherCellPx, ditherGap)

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float bayer4x4(vec2 pos) {
  vec2 p = mod(floor(pos), 4.0);
  int idx = int(p.y) * 4 + int(p.x);
  float v = 0.0;
  if (idx == 0) v = 0.0;
  else if (idx == 1) v = 8.0;
  else if (idx == 2) v = 2.0;
  else if (idx == 3) v = 10.0;
  else if (idx == 4) v = 12.0;
  else if (idx == 5) v = 4.0;
  else if (idx == 6) v = 14.0;
  else if (idx == 7) v = 6.0;
  else if (idx == 8) v = 3.0;
  else if (idx == 9) v = 11.0;
  else if (idx == 10) v = 1.0;
  else if (idx == 11) v = 9.0;
  else if (idx == 12) v = 15.0;
  else if (idx == 13) v = 7.0;
  else if (idx == 14) v = 13.0;
  else v = 5.0;
  return (v + 0.5) / 16.0;
}

vec3 getStopColor(int idx) {
  if (idx == 0) return uColors[0];
  if (idx == 1) return uColors[1];
  if (idx == 2) return uColors[2];
  if (idx == 3) return uColors[3];
  if (idx == 4) return uColors[4];
  if (idx == 5) return uColors[5];
  if (idx == 6) return uColors[6];
  return uColors[7];
}

// Smooth cyclic gradient across active stops (2..8)
vec3 sampleGradient(float t) {
  float n = max(float(uColorCount), 2.0);
  float wrapped = fract(t) * n;
  int i0 = int(floor(wrapped));
  int i1 = i0 + 1;
  if (i1 >= uColorCount) i1 = 0;
  float f = fract(wrapped);
  float eased = f * f * (3.0 - 2.0 * f);
  return mix(getStopColor(i0), getStopColor(i1), mix(f, eased, 0.55));
}

// Evaluate the luminous gradient inside a single discrete wedge cell (O(1) - ZERO LOOPS!)
vec3 evalCell(
  float cellIdx,
  float localF,
  float vOptical,
  float uNorm,
  out float ribbonMask
) {
  float countClamped = uLineParams.x;
  float coreHeat = uLineParams.z;
  float strokeWidth = uLineParams.w;
  float runJitter = uRunParams.z;
  float blurSmooth = uLookParams.w;
  float hollow = uLookParams.y;
  float motionMode = uLookParams.x;

  // Bounded organic optical jitter (uniform-guarded: 0 trig cost when jitter == 0)
  float jitterOffset = 0.0;
  float jitterBreath = 0.0;
  float cellShimmer = 1.0;
  if (runJitter > 0.0001) {
    jitterOffset = (
      sin(cellIdx * 1.61803 + 0.45) * 0.14 +
      sin(cellIdx * 2.71828 + 1.30) * 0.07
    ) * runJitter;
    jitterBreath = sin(uCyclePhase * TAU * 0.5 + cellIdx * 2.1) * 0.032 * runJitter;
    cellShimmer = 1.0 + sin(uCyclePhase * TAU * 0.65 + cellIdx * 1.9) * 0.04 * runJitter;
  }

  // Consistent per-cell vertical phase step (never cancels at 50% or flips into sideways stripes)
  float spreadPhase = cellIdx * uRunParams.y * 0.32;
  float vDepth = vOptical * uRunParams.x;
  // Optional transverse band slant (0 by default -> pure longitudinal ribbon flow, zero candy-cane twist!)
  float diagShift = localF * uEdgeParams.w * 0.45;

  // Smooth integrated flow coordinate (uRunPhase is smoothly accumulated on CPU!)
  float g = vDepth - diagShift - uRunPhase * 0.65 + spreadPhase + jitterOffset + jitterBreath + uRunParams.w;

  // Pure cyclic gradient sample with fast 3-tap Gaussian longitudinal blur
  vec3 baseCol = sampleGradient(g);
  float blurAmt = uGrainBlur.y;
  if (blurAmt > 0.005) {
    float gRad = blurAmt * 0.16;
    vec3 colA = sampleGradient(g - gRad);
    vec3 colB = sampleGradient(g + gRad);
    vec3 blurredCol = colA * 0.25 + baseCol * 0.5 + colB * 0.25;
    baseCol = mix(baseCol, blurredCol, clamp(blurSmooth * 0.72 + uLineParams.y * 0.28, 0.0, 1.0));
  }

  // Perceptual luminance drives incandescent core heat & velvet valley sculpting
  float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
  float brightMask = smoothstep(0.46, 0.94, luma);
  float darkValley = 1.0 - smoothstep(0.14, 0.58, luma);

  float cellPos = (cellIdx < 0.5) ? (localF * 2.0) : localF;
  float flankDist = abs(cellPos - 0.5) * 2.0;
  float valleyPocket = smoothstep(0.15, 0.92, flankDist) * darkValley * clamp(strokeWidth * 2.6, 0.0, 0.65);
  valleyPocket *= (1.0 - uLineParams.y * 0.72);
  vec3 litCol = mix(baseCol, uDeepStop, valleyPocket * 0.58);

  // Core heat lifts bright pastel bands naturally while preserving delicate sakura tint
  float coreIntensity = pow(brightMask, 1.7) * coreHeat;
  vec3 warmCore = mix(baseCol, vec3(1.0, 0.92, 0.97), 0.34);
  litCol = mix(litCol, warmCore, coreIntensity * 0.46);
  litCol += baseCol * coreIntensity * 0.11;

  // Hollow (outline) mode carves luminous twin rails along bright band edges
  float hollowMask = 1.0;
  if (hollow > 0.001) {
    float edgeBand = exp(-pow((luma - 0.58) / (0.14 + strokeWidth * 0.25), 2.0));
    hollowMask = mix(1.0, clamp(edgeBand * 1.45, 0.0, 1.0), hollow);
    litCol = mix(litCol, litCol * (0.25 + edgeBand * 1.35), hollow);
  }

  litCol *= cellShimmer;

  // Outer edge luminance lift on outermost wedge region
  float outerLift = smoothstep(0.72, 1.0, uNorm) * uEdgeParams.x * 0.12;
  litCol = mix(litCol, mix(litCol, warmCore, 0.35) * 1.12, clamp(outerLift, 0.0, 0.55));

  // Motion mode envelope
  float motionEnv = 1.0;
  if (motionMode > 0.5 && motionMode < 1.5) {
    float pulse = fract(vOptical * 1.15 - uRunPhase * 0.72 + spreadPhase * 0.5 + jitterOffset);
    motionEnv = pow(smoothstep(0.0, 0.28, pulse) * smoothstep(1.0, 0.42, pulse), 1.35) * 1.5 + 0.06;
  } else if (motionMode >= 1.5 && motionMode < 2.5) {
    float normCell = cellIdx / countClamped;
    motionEnv = 0.5 + 0.5 * sin((vOptical * 2.2 - uRunPhase * 1.1 + normCell * 2.4 + jitterOffset * 3.0) * PI);
  }

  ribbonMask = hollowMask * clamp(motionEnv, 0.0, 1.0);
  return litCol * motionEnv;
}

void main() {
  // Optional pixel-block quantization when dither is active (guarantees crisp per-cell Bayer + gap grid)
  float ditherAmt = uEffectParams.z;
  vec2 rawFrag = gl_FragCoord.xy;
  vec2 ditherCell = rawFrag;
  vec2 sampleFrag = rawFrag;
  if (ditherAmt > 0.001 && uDitherParams.x > 1.01) {
    ditherCell = floor(rawFrag / uDitherParams.x);
    sampleFrag = (ditherCell + 0.5) * uDitherParams.x;
  }

  vec2 uv = sampleFrag * uInvResolution;
  // Center-anchored uniform zoom & translation: preserves scale, baseWidth, flareSpan,
  // flareCurve, and angle identically when morphing or flipping invertFunnel (0% <-> 100%)!
  float invScale = uTransform.z;
  float px = uTransform.w;
  float cx = (uv.x - 0.5 - uTransform.x) * invScale;
  float v = (0.5 - uv.y - uTransform.y) * invScale + 0.5;

  // Optional rotation around the exact same center pivot (aspect-preserved, CPU-precomputed cos/sin)
  if (uAngleVec.z > 0.5) {
    vec2 centered = vec2(cx * uAspectVec.x, v - 0.5);
    vec2 rot = vec2(
      centered.x * uAngleVec.x - centered.y * uAngleVec.y,
      centered.x * uAngleVec.y + centered.y * uAngleVec.x
    );
    cx = rot.x * uAspectVec.y;
    v = rot.y + 0.5;
  }

  // Optional fluted refractive glass distortion (applied before optical depth & silhouette)
  float glassAmt = uEffectParams.w;
  if (glassAmt > 0.001) {
    cx += sin(cx * 68.0 + v * 5.0) * 0.011 * glassAmt;
    v += cos(cx * 42.0 - v * 8.0) * 0.006 * glassAmt;
  }

  float baseW = uShapeParams.x;
  float spanW = uShapeParams.y;
  float curveP = uShapeParams.z;
  float invMorph = uShapeParams.w;

  float vPos = clamp(v, 0.0, 4.0);
  float vInv = clamp(1.0 - v, 0.0, 4.0);

  // Uniform-coherent fast paths: straight parallel columns (curveP == 0) or normal/inverted funnel
  const float vEps = 0.002;
  const float vEpsPow = 0.004789; // pow(0.002, 0.86)
  float vOptical;
  float halfW;

  if (invMorph <= 0.0005) {
    vOptical = (v >= 0.0)
      ? (pow(v + vEps, 0.86) - vEpsPow)
      : -(pow(-v + vEps, 0.86) - vEpsPow);
    halfW = (curveP <= 0.0005)
      ? ((baseW + spanW) * uBreatheVec.x)
      : ((baseW + spanW * pow(max(vPos, 0.00015), curveP)) * uBreatheVec.x);
  } else if (invMorph >= 0.9995) {
    float dBot = 1.0 - v;
    vOptical = (dBot >= 0.0)
      ? (1.0 - (pow(dBot + vEps, 0.86) - vEpsPow))
      : (1.0 + (pow(-dBot + vEps, 0.86) - vEpsPow));
    halfW = (curveP <= 0.0005)
      ? ((baseW + spanW) * uBreatheVec.x)
      : ((baseW + spanW * pow(max(vInv, 0.00015), curveP)) * uBreatheVec.x);
  } else {
    float vTopCurve = (v >= 0.0)
      ? (pow(v + vEps, 0.86) - vEpsPow)
      : -(pow(-v + vEps, 0.86) - vEpsPow);
    float dBot = 1.0 - v;
    float vBotCurve = (dBot >= 0.0)
      ? (1.0 - (pow(dBot + vEps, 0.86) - vEpsPow))
      : (1.0 + (pow(-dBot + vEps, 0.86) - vEpsPow));
    vOptical = mix(vTopCurve, vBotCurve, invMorph);
    if (curveP <= 0.0005) {
      halfW = (baseW + spanW) * uBreatheVec.x;
    } else {
      float halfWNormal = baseW + spanW * pow(max(vPos, 0.00015), curveP);
      float halfWInverted = baseW + spanW * pow(max(vInv, 0.00015), curveP);
      halfW = mix(halfWNormal, halfWInverted, invMorph) * uBreatheVec.x;
    }
  }

  // Subtle harmonic lateral sway (anchored smoothly at active apex, or uniform on straight columns)
  float swayAmt = uEffectParams.y;
  if (abs(swayAmt) > 0.0001) {
    float swayWeight = (curveP <= 0.0005)
      ? 1.0
      : ((invMorph <= 0.0005)
        ? pow(vPos, 1.15)
        : ((invMorph >= 0.9995) ? pow(vInv, 1.15) : mix(pow(vPos, 1.15), pow(vInv, 1.15), invMorph)));
    cx += sin(uCyclePhase * TAU - v * 2.6) * swayAmt * swayWeight;
  }

  float safeHalfW = max(halfW, px * 0.75);
  float ax = abs(cx);
  float u = ax / safeHalfW;

  // Pinch-aware 1px needle-tip cutoff (CPU-precomputed pinch weights; 0 when straight)
  float topCut = smoothstep(-px * 1.5, px * 1.5, v);
  float botCut = smoothstep(-px * 1.5, px * 1.5, 1.0 - v);
  float endMask = mix(1.0, topCut, uPinchWeights.x) * mix(1.0, botCut, uPinchWeights.y);

  // Outer silhouette mask (razor-sharp 1.2px AA when clipBlur is ON; silky symmetric feather when OFF)
  float blurAmt = uGrainBlur.y;
  float clipBlur = uBlurGlowParams.y;
  float outerFeather = uBlurGlowParams.x;
  float innerFeather = mix(-px * 0.6, -outerFeather * 0.65, (1.0 - clipBlur) * clamp(blurAmt * 0.7, 0.0, 1.0));
  float distOutside = ax - halfW;
  float insideFan = (1.0 - smoothstep(innerFeather, outerFeather, distOutside)) * endMask;

  // Early-out optimization: pixels purely in background or when opacity == 0 skip ALL cell math!
  vec3 color = uBackground;
  float trailMask = 0.0;
  float curveOpacity = uGrainBlur.z;
  float glowAmt = uBlurGlowParams.z;
  float bleedFactor = (1.0 - clipBlur) * blurAmt;
  float haloSpread = 0.035 + bleedFactor * 0.16 + glowAmt * 0.22;
  bool inHaloReach = (glowAmt > 0.001 || bleedFactor > 0.001) && (distOutside < haloSpread * 3.4);

  if (curveOpacity > 0.001 && (insideFan > 0.001 || inHaloReach)) {
    float countClamped = uLineParams.x;
    float crossBlur = uLineParams.y;
    // Clamp u to [0..1] outside the fan silhouette so outer blur/halo diffuses the true edge color
    // smoothly with ZERO phantom radial stripes extending into the background!
    float uSample = min(u, 1.0);

    float maskA = 1.0;
    vec3 cellCol;

    if (insideFan <= 0.001) {
      // Pure outer halo pixel (uSample == 1.0): single edge evaluation avoids 4x redundant taps!
      cellCol = evalCell(countClamped, 0.5, vOptical, 1.0, maskA);
    } else if (crossBlur >= 0.499) {
      // Fully diffused high-blur mode: direct 3-tap continuous Gaussian defocus (skips cell-wall AA)
      float uCells = uSample * countClamped;
      float spread = 0.45 + crossBlur * 1.85;
      float mC = 1.0;
      float mL = 1.0;
      float mR = 1.0;
      vec3 cCenter = evalCell(uCells, 0.5, vOptical, uSample, mC);
      vec3 cLeft = evalCell(abs(uCells - spread), 0.5, vOptical, uSample, mL);
      vec3 cRight = evalCell(min(uCells + spread, countClamped), 0.5, vOptical, uSample, mR);
      cellCol = cLeft * 0.25 + cCenter * 0.5 + cRight * 0.25;
      maskA = mL * 0.25 + mC * 0.5 + mR * 0.25;
    } else {
      // O(1) Analytic Wedge Cell Mapping
      float s = uSample * countClamped + 0.5;
      float cellIdx = floor(s);
      float localF = (cellIdx < 0.5) ? (uSample * countClamped) : fract(s);

      cellCol = evalCell(cellIdx, localF, vOptical, uSample, maskA);

      // Analytic 1.2px anti-aliasing along cell boundary wall (widens smoothly with edgeSoftness/blur)
      float cellEdgeWidth = max(
        (px * 1.25 * countClamped) / safeHalfW,
        uEffectParams.x * 0.45 + crossBlur * 0.45
      );
      float distToRightWall = 1.0 - fract(s);
      float distToLeftWall = fract(s);

      if (cellEdgeWidth > 0.0001 && distToRightWall < cellEdgeWidth) {
        float maskB = 1.0;
        vec3 nextCol = evalCell(cellIdx + 1.0, 0.0, vOptical, uSample, maskB);
        float tBlend = clamp(0.5 * (1.0 - distToRightWall / cellEdgeWidth), 0.0, 0.5);
        cellCol = mix(cellCol, nextCol, tBlend);
        maskA = mix(maskA, maskB, tBlend);
      } else if (cellIdx >= 1.0 && cellEdgeWidth > 0.0001 && distToLeftWall < cellEdgeWidth) {
        float maskB = 1.0;
        float prevCell = cellIdx - 1.0;
        float prevLocal = (prevCell < 0.5) ? 0.5 : 1.0;
        vec3 prevCol = evalCell(prevCell, prevLocal, vOptical, uSample, maskB);
        float tBlend = clamp(0.5 * (1.0 - distToLeftWall / cellEdgeWidth), 0.0, 0.5);
        cellCol = mix(cellCol, prevCol, tBlend);
        maskA = mix(maskA, maskB, tBlend);
      }

      // Smooth blend into continuous-field transverse Gaussian defocus for moderate blur (0.09..1.2)
      if (crossBlur > 0.001) {
        float uCells = uSample * countClamped;
        float spread = 0.45 + crossBlur * 1.85;
        float mC = 1.0;
        float mL = 1.0;
        float mR = 1.0;
        vec3 cCenter = evalCell(uCells, 0.5, vOptical, uSample, mC);
        vec3 cLeft = evalCell(abs(uCells - spread), 0.5, vOptical, uSample, mL);
        vec3 cRight = evalCell(min(uCells + spread, countClamped), 0.5, vOptical, uSample, mR);
        vec3 blurFanCol = cLeft * 0.25 + cCenter * 0.5 + cRight * 0.25;
        float blurFanMask = mL * 0.25 + mC * 0.5 + mR * 0.25;
        float diffuseMix = smoothstep(0.0, 0.5, crossBlur);
        cellCol = mix(cellCol, blurFanCol, diffuseMix);
        maskA = mix(maskA, blurFanMask, diffuseMix);
      }
    }

    // Incandescent spire convergence ONLY at genuinely pinched needle tips (CPU-precomputed weights)
    if (uPinchWeights.z > 0.001 || uPinchWeights.w > 0.001) {
      float apexBoost = (
        exp(-abs(v) * 16.0) * uPinchWeights.z +
        exp(-abs(1.0 - v) * 16.0) * uPinchWeights.w
      ) * (0.12 + uLineParams.z * 0.18) * (1.0 - crossBlur * 0.65);
      cellCol += vec3(0.88, 0.92, 1.0) * apexBoost;
    }

    // Razor-crisp delicate centre seam along cx = 0 (softens naturally under high blur)
    if (uEdgeParams.y > 0.001) {
      float seamProfile = exp(-pow(ax / uEdgeParams.z, 2.0));
      cellCol = mix(cellCol, uSeamTint, uEdgeParams.y * seamProfile * 0.85 * (1.0 - crossBlur * 0.65));
    }

    // Apply gain & breathing modulation
    vec3 litFan = cellCol * (uLookParams.z * uBreatheVec.y);
    float fanAlpha = clamp(insideFan * maskA, 0.0, 1.0) * curveOpacity;
    float haloAlpha = 0.0;

    // Optional outer atmospheric Gaussian bloom ONLY when glow > 0 OR clipBlur is OFF
    if (glowAmt > 0.001 || clipBlur < 0.5) {
      float posOutside = max(distOutside, 0.0);
      float haloStrength = min(bleedFactor * 0.22, 0.55) + glowAmt * 0.52;
      float haloFalloff = exp(-pow(posOutside / max(haloSpread, 0.005), 1.65)) * endMask;
      haloAlpha = clamp(haloFalloff * haloStrength * curveOpacity, 0.0, 1.0);
      color += mix(uColors[0], litFan, 0.52) * haloFalloff * haloStrength * uLookParams.z * curveOpacity;
    }

    color = mix(color, litFan, fanAlpha);
    trailMask = clamp(max(fanAlpha, haloAlpha), 0.0, 1.0);
  }

  // Blow-out highlight overexposure
  float blowOut = uBlurGlowParams.w;
  if (blowOut > 0.001) {
    vec3 bright = max(color - vec3(0.42), vec3(0.0));
    color += pow(bright, vec3(1.35)) * blowOut * 2.4;
  }

  // Air (atmospheric haze lift) & color grade — track identical graded pureBg so trail-only dither blends seamlessly!
  vec3 pureBg = uBackground;
  float airAmt = uColorGradeParams.x;
  if (airAmt > 0.001) {
    vec3 mistTint = mix(uBackground + vec3(0.08, 0.11, 0.22), vec3(0.76, 0.84, 0.98), 0.35);
    color = mix(color, mistTint, airAmt * 0.42);
    pureBg = mix(pureBg, mistTint, airAmt * 0.42);
  }

  // Lightness, Contrast, Saturation (uniform-guarded when neutral)
  if (abs(uColorGradeParams.y) > 0.0005) {
    color += vec3(uColorGradeParams.y);
    pureBg += vec3(uColorGradeParams.y);
  }
  if (abs(uColorGradeParams.z - 1.0) > 0.0005) {
    color = (color - 0.5) * uColorGradeParams.z + 0.5;
    pureBg = (pureBg - 0.5) * uColorGradeParams.z + 0.5;
  }
  if (abs(uColorGradeParams.w - 1.0) > 0.0005) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luma), color, uColorGradeParams.w);
    float bgLuma = dot(pureBg, vec3(0.2126, 0.7152, 0.0722));
    pureBg = mix(vec3(bgLuma), pureBg, uColorGradeParams.w);
  }

  // Ordered Bayer 4x4 dithering ONLY on the light trail — background remains 100% pure & untouched!
  if (ditherAmt > 0.001 && trailMask > 0.002) {
    float b = bayer4x4(ditherCell) - 0.5;
    float levels = mix(24.0, 4.0, clamp(ditherAmt, 0.0, 1.0));
    vec3 dithered = floor(color * levels + b * 0.9 + 0.5) / levels;

    float pixelMask = 1.0;
    float gapFrac = uDitherParams.y;
    if (gapFrac > 0.001) {
      float cellPx = max(uDitherParams.x, 2.0);
      vec2 cellLocal = fract(rawFrag / cellPx);
      vec2 dCenter = abs(cellLocal - 0.5);
      float halfLit = 0.5 * (1.0 - gapFrac);
      float aa = 0.65 / cellPx;
      vec2 pEdge = 1.0 - smoothstep(halfLit - aa, halfLit + aa, dCenter);
      pixelMask = pEdge.x * pEdge.y;
    }

    float ditherAlpha = smoothstep(0.002, 0.06, trailMask) * pixelMask;
    color = mix(pureBg, dithered, ditherAlpha);
  }

  // Crisp subtle film grain
  if (uGrainBlur.x > 0.0005) {
    float n = hash21(rawFrag + vec2(fract(uCyclePhase * 11.3) * 137.0, fract(uCyclePhase * 7.1) * 293.0)) - 0.5;
    color += vec3(n) * uGrainBlur.x * 0.9;
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

/* -------------------------------------------------------------------------- */
/*  Internal Animatable Uniform State                                         */
/* -------------------------------------------------------------------------- */

interface AnimState {
  bgR: number;
  bgG: number;
  bgB: number;
  c0R: number; c0G: number; c0B: number;
  c1R: number; c1G: number; c1B: number;
  c2R: number; c2G: number; c2B: number;
  c3R: number; c3G: number; c3B: number;
  c4R: number; c4G: number; c4B: number;
  c5R: number; c5G: number; c5B: number;
  c6R: number; c6G: number; c6B: number;
  c7R: number; c7G: number; c7B: number;
  colorCount: number;

  offsetX: number;
  offsetY: number;
  scale: number;
  phaseOffset: number;

  motionMode: number;
  baseWidth: number;
  flareSpan: number;
  flareCurve: number;
  invertFunnel: number;
  opacity: number;

  count: number;
  coreHeat: number;
  strokeWidth: number;
  outerEdge: number;
  centreSeam: number;
  seamWidth: number;
  bandSkew: number;

  runDirection: number;
  runSpeed: number;
  runStretch: number;
  runSpread: number;
  runJitter: number;

  period: number;

  hollow: number;
  angle: number;
  grain: number;
  gain: number;
  blur: number;
  clipBlur: number;
  edgeSoftness: number;
  glow: number;
  blowOut: number;
  sway: number;

  dither: number;
  ditherPixelSize: number;
  ditherGap: number;
  glass: number;
  air: number;
  lightness: number;
  contrast: number;
  saturation: number;
  breathe: number;

  effectiveTimeScale: number;
}

function buildAnimTargets(
  cfg: LightTrailConfig,
  effectiveTimeScale: number,
  isReducedMotionActive: boolean
): AnimState {
  const bg = parseHexToRgb(cfg.background);
  const stops = normalizeGradientStops(cfg.colors);
  const padded: RgbTuple[] = [];
  for (let i = 0; i < 8; i++) {
    padded.push(stops[Math.min(i, stops.length - 1)]);
  }

  return {
    bgR: bg[0],
    bgG: bg[1],
    bgB: bg[2],
    c0R: padded[0][0], c0G: padded[0][1], c0B: padded[0][2],
    c1R: padded[1][0], c1G: padded[1][1], c1B: padded[1][2],
    c2R: padded[2][0], c2G: padded[2][1], c2B: padded[2][2],
    c3R: padded[3][0], c3G: padded[3][1], c3B: padded[3][2],
    c4R: padded[4][0], c4G: padded[4][1], c4B: padded[4][2],
    c5R: padded[5][0], c5G: padded[5][1], c5B: padded[5][2],
    c6R: padded[6][0], c6G: padded[6][1], c6B: padded[6][2],
    c7R: padded[7][0], c7G: padded[7][1], c7B: padded[7][2],
    colorCount: stops.length,

    offsetX: cfg.offsetX,
    offsetY: cfg.offsetY,
    scale: cfg.scale,
    phaseOffset: cfg.phaseOffset,

    motionMode: motionModeToIndex(cfg.motion),
    baseWidth: cfg.baseWidth,
    flareSpan: cfg.flareSpan,
    flareCurve: cfg.flareCurve,
    invertFunnel: cfg.invertFunnel,
    opacity: cfg.opacity,

    count: cfg.count,
    coreHeat: cfg.coreHeat,
    strokeWidth: cfg.strokeWidth,
    outerEdge: cfg.outerEdge,
    centreSeam: cfg.centreSeam,
    seamWidth: cfg.seamWidth,
    bandSkew: cfg.bandSkew,

    runDirection: cfg.runDirection === 'up' ? -1 : 1,
    runSpeed: cfg.runSpeed,
    runStretch: cfg.runStretch,
    runSpread: cfg.runSpread,
    runJitter: cfg.runJitter,

    period: cfg.period,

    hollow: cfg.hollow,
    angle: cfg.angle,
    grain: cfg.grain,
    gain: cfg.gain,
    blur: cfg.blur,
    clipBlur: cfg.clipBlur ? 1 : 0,
    edgeSoftness: cfg.edgeSoftness,
    glow: cfg.glow,
    blowOut: cfg.blowOut,
    sway: isReducedMotionActive ? 0 : cfg.sway,

    dither: cfg.dither,
    ditherPixelSize: cfg.ditherPixelSize,
    ditherGap: cfg.ditherGap,
    glass: cfg.glass,
    air: cfg.air,
    lightness: cfg.lightness,
    contrast: cfg.contrast,
    saturation: cfg.saturation,
    breathe: isReducedMotionActive ? 0 : cfg.breathe,

    effectiveTimeScale,
  };
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('[LightTrail] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(renderer);
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*  LightTrail Component                                                      */
/* -------------------------------------------------------------------------- */

export const LightTrail = forwardRef<LightTrailHandle, LightTrailProps>(
  function LightTrail(props, ref) {
    const {
      progress,
      gsapInstance,
      maxDpr,
      onReady,
      className = '',
      style,
      ...rest
    } = props;

    const config: LightTrailConfig = {
      ...DEFAULT_LIGHT_TRAIL_PROPS,
      ...rest,
      colors:
        Array.isArray(rest.colors) && rest.colors.length >= 2
          ? rest.colors
          : DEFAULT_LIGHT_TRAIL_PROPS.colors,
    };

    const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return false;
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    });
    const [gsapSource, setGsapSource] = useState<GsapSource>(() =>
      isValidGsap(gsapInstance) ? 'prop' : 'npm'
    );
    const gsapLoaded = true;
    const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const gsapRef = useRef<GsapLike | null>(
      resolveGsapInstance({ gsapInstance }).gsap
    );
    const onReadyRef = useRef(onReady);
    onReadyRef.current = onReady;

    const { effectiveTimeScale, isReducedMotionActive } = resolveEffectiveTimeScale({
      paused: config.paused,
      motion: config.motion,
      timeScale: config.timeScale,
      reducedMotion: config.reducedMotion,
      systemPrefersReducedMotion: systemReducedMotion,
      reducedMotionSpeed: config.reducedMotionSpeed,
    });

    // Live mutable state interpolated smoothly by GSAP (or built-in zero-dep ease engine)
    const animStateRef = useRef<AnimState>(
      buildAnimTargets(config, effectiveTimeScale, isReducedMotionActive)
    );
    // Built-in zero-dependency tween state (fallback if no GSAP instance is active)
    const fallbackTweenRef = useRef<{
      start: Record<string, number>;
      end: Record<string, number>;
      elapsed: number;
      duration: number;
      ease: string;
      onUpdate?: () => void;
      onComplete?: () => void;
    } | null>(null);
    // Smooth incremental phase accumulators (eliminates speed/direction strobe flashing!)
    const runPhaseRef = useRef<number>(0.42);
    const cyclePhaseRef = useRef<number>(0.18);
    const manualProgressRef = useRef<number | null>(
      typeof progress === 'number' ? progress : null
    );
    const imperativePausedRef = useRef<boolean>(false);
    // Tracks dirty frames, static uniform uploads, & active GSAP tweens for 0% idle GPU
    const needsRenderRef = useRef<boolean>(true);
    const uniformsDirtyRef = useRef<boolean>(true);
    const externalStateExposedRef = useRef<boolean>(false);
    const activeTweensRef = useRef<number>(0);

    const startFallbackTween = (
      targets: Record<string, number>,
      duration: number,
      ease: string,
      onUpdate?: () => void,
      onComplete?: () => void
    ) => {
      const stateRec = animStateRef.current as unknown as Record<string, number>;
      if (duration <= 0.001) {
        fallbackTweenRef.current = null;
        Object.assign(stateRec, targets);
        uniformsDirtyRef.current = true;
        needsRenderRef.current = true;
        onUpdate?.();
        if (onComplete) {
          window.setTimeout(onComplete, 0);
        }
        return;
      }
      const start: Record<string, number> = {};
      for (const k of Object.keys(targets)) {
        start[k] = typeof stateRec[k] === 'number' ? stateRec[k] : targets[k];
      }
      fallbackTweenRef.current = {
        start,
        end: targets,
        elapsed: 0,
        duration,
        ease,
        onUpdate,
        onComplete,
      };
      activeTweensRef.current = 1;
      uniformsDirtyRef.current = true;
      needsRenderRef.current = true;
    };

    // Track OS prefers-reduced-motion changes live
    useEffect(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);
      setSystemReducedMotion(mq.matches);
      if (mq.addEventListener) {
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      }
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }, []);

    useEffect(() => {
      manualProgressRef.current = typeof progress === 'number' ? progress : null;
      needsRenderRef.current = true;
    }, [progress]);

    const colorsKey = config.colors.join(',');

    // Smoothly tween uniforms via GSAP whenever props update
    useEffect(() => {
      const next = buildAnimTargets(config, effectiveTimeScale, isReducedMotionActive);
      const gsap = gsapRef.current;
      const dur = Math.max(0, config.transitionDuration);

      animStateRef.current.colorCount = next.colorCount;
      animStateRef.current.motionMode = next.motionMode;
      needsRenderRef.current = true;
      uniformsDirtyRef.current = true;

      if (gsap && dur > 0.001) {
        fallbackTweenRef.current = null;
        let settled = false;
        const settle = () => {
          if (settled) return;
          settled = true;
          activeTweensRef.current = Math.max(0, activeTweensRef.current - 1);
          uniformsDirtyRef.current = true;
          needsRenderRef.current = true;
        };
        activeTweensRef.current += 1;
        gsap.to(animStateRef.current, {
          ...next,
          duration: dur,
          ease: 'power2.out',
          overwrite: 'auto',
          onUpdate: () => {
            uniformsDirtyRef.current = true;
            needsRenderRef.current = true;
          },
          onComplete: settle,
          onInterrupt: settle,
        });
      } else if (dur > 0.001) {
        startFallbackTween(next as unknown as Record<string, number>, dur, 'power2.out');
      } else {
        fallbackTweenRef.current = null;
        Object.assign(animStateRef.current, next);
      }
    }, [
      config.background,
      colorsKey,
      config.offsetX,
      config.offsetY,
      config.scale,
      config.phaseOffset,
      config.motion,
      config.baseWidth,
      config.flareSpan,
      config.flareCurve,
      config.invertFunnel,
      config.opacity,
      config.count,
      config.coreHeat,
      config.strokeWidth,
      config.outerEdge,
      config.centreSeam,
      config.seamWidth,
      config.bandSkew,
      config.runDirection,
      config.runSpeed,
      config.runStretch,
      config.runSpread,
      config.runJitter,
      config.period,
      config.hollow,
      config.angle,
      config.grain,
      config.gain,
      config.blur,
      config.clipBlur,
      config.edgeSoftness,
      config.glow,
      config.blowOut,
      config.sway,
      config.dither,
      config.ditherPixelSize,
      config.ditherGap,
      config.glass,
      config.air,
      config.lightness,
      config.contrast,
      config.saturation,
      config.breathe,
      config.transitionDuration,
      effectiveTimeScale,
      isReducedMotionActive,
    ]);

    const renderExportRef = useRef<
      ((width: number, height: number) => HTMLCanvasElement | null) | null
    >(null);

    // Imperative handle for host apps using GSAP directly on the component ref
    const handleRef = useRef<LightTrailHandle>({
      animateTo(next, gsapVars = {}) {
        const targets: Record<string, number> = {};
        if (typeof next.background === 'string') {
          const [r, g, b] = parseHexToRgb(next.background);
          targets.bgR = r;
          targets.bgG = g;
          targets.bgB = b;
        }
        if (Array.isArray(next.colors) && next.colors.length >= 2) {
          const stops = normalizeGradientStops(next.colors);
          animStateRef.current.colorCount = stops.length;
          for (let i = 0; i < 8; i++) {
            const c = stops[Math.min(i, stops.length - 1)];
            targets[`c${i}R`] = c[0];
            targets[`c${i}G`] = c[1];
            targets[`c${i}B`] = c[2];
          }
        }
        if (next.runDirection === 'up' || next.runDirection === 'down') {
          targets.runDirection = next.runDirection === 'up' ? -1 : 1;
        }
        const numericKeys: Array<keyof AnimState> = [
          'offsetX', 'offsetY', 'scale', 'phaseOffset',
          'baseWidth', 'flareSpan', 'flareCurve', 'invertFunnel', 'opacity', 'count', 'coreHeat',
          'strokeWidth', 'outerEdge', 'centreSeam', 'seamWidth', 'bandSkew',
          'runSpeed', 'runStretch', 'runSpread', 'runJitter', 'period',
          'hollow', 'angle', 'grain', 'gain', 'blur', 'edgeSoftness', 'glow',
          'blowOut', 'sway', 'dither', 'ditherPixelSize', 'ditherGap', 'glass', 'air', 'lightness',
          'contrast', 'saturation', 'breathe',
        ];
        for (const k of numericKeys) {
          const val = (next as Record<string, unknown>)[k];
          if (typeof val === 'number' && Number.isFinite(val)) {
            targets[k] = val;
          }
        }
        if (typeof next.timeScale === 'number' && Number.isFinite(next.timeScale)) {
          targets.effectiveTimeScale = Math.max(0, next.timeScale);
        }

        needsRenderRef.current = true;
        uniformsDirtyRef.current = true;
        const gsap = gsapRef.current;
        if (gsap) {
          fallbackTweenRef.current = null;
          const userOnUpdate = gsapVars.onUpdate;
          const userOnComplete = gsapVars.onComplete;
          let settled = false;
          const settle = (invokeUserComplete: boolean) => {
            if (settled) return;
            settled = true;
            activeTweensRef.current = Math.max(0, activeTweensRef.current - 1);
            uniformsDirtyRef.current = true;
            needsRenderRef.current = true;
            if (invokeUserComplete) userOnComplete?.();
          };
          activeTweensRef.current += 1;
          gsap.to(animStateRef.current, {
            duration: 0.8,
            ease: 'power2.inOut',
            overwrite: 'auto',
            ...gsapVars,
            ...targets,
            onUpdate: () => {
              uniformsDirtyRef.current = true;
              needsRenderRef.current = true;
              userOnUpdate?.();
            },
            onComplete: () => settle(true),
            onInterrupt: () => settle(false),
          });
        } else {
          const dur = typeof gsapVars.duration === 'number' ? Math.max(0, gsapVars.duration) : 0.8;
          const ease = typeof gsapVars.ease === 'string' ? gsapVars.ease : 'power2.inOut';
          startFallbackTween(targets, dur, ease, gsapVars.onUpdate, gsapVars.onComplete);
        }
      },
      killTweens() {
        fallbackTweenRef.current = null;
        const gsap = gsapRef.current;
        if (gsap) {
          gsap.killTweensOf(animStateRef.current);
        }
        activeTweensRef.current = 0;
        uniformsDirtyRef.current = true;
        needsRenderRef.current = true;
      },
      setTimeScale(scale, duration = 0.5) {
        const safe = Math.max(0, scale);
        needsRenderRef.current = true;
        uniformsDirtyRef.current = true;
        const gsap = gsapRef.current;
        if (gsap && duration > 0) {
          fallbackTweenRef.current = null;
          let settled = false;
          const settle = () => {
            if (settled) return;
            settled = true;
            activeTweensRef.current = Math.max(0, activeTweensRef.current - 1);
            uniformsDirtyRef.current = true;
            needsRenderRef.current = true;
          };
          activeTweensRef.current += 1;
          gsap.to(animStateRef.current, {
            effectiveTimeScale: safe,
            duration,
            ease: 'power2.out',
            overwrite: 'auto',
            onUpdate: () => {
              uniformsDirtyRef.current = true;
              needsRenderRef.current = true;
            },
            onComplete: settle,
            onInterrupt: settle,
          });
        } else if (duration > 0) {
          startFallbackTween({ effectiveTimeScale: safe }, duration, 'power2.out');
        } else {
          fallbackTweenRef.current = null;
          animStateRef.current.effectiveTimeScale = safe;
        }
      },
      pause() {
        imperativePausedRef.current = true;
      },
      play() {
        imperativePausedRef.current = false;
        needsRenderRef.current = true;
      },
      setProgress(value) {
        manualProgressRef.current = value;
        needsRenderRef.current = true;
      },
      getGsap() {
        return gsapRef.current;
      },
      getState() {
        externalStateExposedRef.current = true;
        uniformsDirtyRef.current = true;
        needsRenderRef.current = true;
        return animStateRef.current as unknown as Record<string, number>;
      },
      renderFrameToCanvas(width: number, height: number) {
        return renderExportRef.current ? renderExportRef.current(width, height) : null;
      },
    });

    useImperativeHandle(ref, () => handleRef.current, []);

    // Mount WebGL once & attach GSAP ticker (with idle sleep & rAF fallback)
    useEffect(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      let disposed = false;
      let contextLost = false;
      let rafId = 0;
      let softwareTimerId = 0;
      let gsapTickerFn: ((time: number, deltaTime: number) => void) | null = null;
      let activeGsap: GsapLike | null = null;
      let lastFrameMs = performance.now();

      const gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });

      if (!gl) {
        setWebglUnavailable(true);
        return;
      }

      const isSoftwareGl = detectSoftwareWebGL(gl);

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) {
        setWebglUnavailable(true);
        return;
      }

      const program = gl.createProgram();
      if (!program) {
        setWebglUnavailable(true);
        return;
      }
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('[LightTrail] Program link error:', gl.getProgramInfoLog(program));
        setWebglUnavailable(true);
        return;
      }

      gl.useProgram(program);

      const vertexBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const aPosLoc = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(aPosLoc);
      gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

      const u = {
        runPhase: gl.getUniformLocation(program, 'uRunPhase'),
        cyclePhase: gl.getUniformLocation(program, 'uCyclePhase'),
        breatheVec: gl.getUniformLocation(program, 'uBreatheVec'),
        invResolution: gl.getUniformLocation(program, 'uInvResolution'),
        aspectVec: gl.getUniformLocation(program, 'uAspectVec'),
        transform: gl.getUniformLocation(program, 'uTransform'),
        angleVec: gl.getUniformLocation(program, 'uAngleVec'),
        shapeParams: gl.getUniformLocation(program, 'uShapeParams'),
        pinchWeights: gl.getUniformLocation(program, 'uPinchWeights'),
        background: gl.getUniformLocation(program, 'uBackground'),
        colors: gl.getUniformLocation(program, 'uColors'),
        colorCount: gl.getUniformLocation(program, 'uColorCount'),
        deepStop: gl.getUniformLocation(program, 'uDeepStop'),
        seamTint: gl.getUniformLocation(program, 'uSeamTint'),
        lineParams: gl.getUniformLocation(program, 'uLineParams'),
        edgeParams: gl.getUniformLocation(program, 'uEdgeParams'),
        runParams: gl.getUniformLocation(program, 'uRunParams'),
        lookParams: gl.getUniformLocation(program, 'uLookParams'),
        blurGlowParams: gl.getUniformLocation(program, 'uBlurGlowParams'),
        effectParams: gl.getUniformLocation(program, 'uEffectParams'),
        colorGradeParams: gl.getUniformLocation(program, 'uColorGradeParams'),
        grainBlur: gl.getUniformLocation(program, 'uGrainBlur'),
        ditherParams: gl.getUniformLocation(program, 'uDitherParams'),
      };

      const colorArray = new Float32Array(24);
      let invResX = 1;
      let invResY = 1;
      let aspect = 1;
      let invAspect = 1;
      let currentDpr = 1;
      let isInViewport = true;
      let isTabVisible = typeof document === 'undefined' ? true : !document.hidden;

      const smoothstepCpu = (e0: number, e1: number, x: number): number => {
        const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      };

      const resize = () => {
        const rect = container.getBoundingClientRect();
        const cap = maxDpr ?? (isSoftwareGl ? 0.5 : 2);
        const dpr = Math.min(window.devicePixelRatio || 1, cap);
        currentDpr = dpr;
        const w = Math.max(1, Math.round(rect.width * dpr));
        const h = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          invResX = 1 / w;
          invResY = 1 / h;
          aspect = w / h;
          invAspect = h / w;
          gl.viewport(0, 0, w, h);
          uniformsDirtyRef.current = true;
          needsRenderRef.current = true;
        }
      };

      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(container);

      // Zero-GPU auto-sleep when scrolled out of viewport or in background tab
      let io: IntersectionObserver | null = null;
      if (typeof IntersectionObserver !== 'undefined') {
        io = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (entry) {
              isInViewport = entry.isIntersecting;
              if (isInViewport) {
                lastFrameMs = performance.now();
                needsRenderRef.current = true;
              }
            }
          },
          { threshold: 0 }
        );
        io.observe(container);
      }

      const onVisibilityChange = () => {
        isTabVisible = !document.hidden;
        if (isTabVisible) {
          lastFrameMs = performance.now();
          needsRenderRef.current = true;
        }
      };
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }

      type UniformLocations = typeof u;

      const uploadPackedUniformsTo = (
        glCtx: WebGLRenderingContext,
        locs: UniformLocations,
        st: AnimState,
        w: number,
        h: number,
        dprScale: number,
        buf: Float32Array
      ) => {
        const colorCount = Math.max(2, Math.min(8, Math.round(st.colorCount)));
        buf[0] = st.c0R; buf[1] = st.c0G; buf[2] = st.c0B;
        buf[3] = st.c1R; buf[4] = st.c1G; buf[5] = st.c1B;
        buf[6] = st.c2R; buf[7] = st.c2G; buf[8] = st.c2B;
        buf[9] = st.c3R; buf[10] = st.c3G; buf[11] = st.c3B;
        buf[12] = st.c4R; buf[13] = st.c4G; buf[14] = st.c4B;
        buf[15] = st.c5R; buf[16] = st.c5G; buf[17] = st.c5B;
        buf[18] = st.c6R; buf[19] = st.c6G; buf[20] = st.c6B;
        buf[21] = st.c7R; buf[22] = st.c7G; buf[23] = st.c7B;

        const lastBase = (colorCount - 1) * 3;
        const lastR = buf[lastBase];
        const lastG = buf[lastBase + 1];
        const lastB = buf[lastBase + 2];

        const invX = 1 / Math.max(1, w);
        const invY = 1 / Math.max(1, h);
        const asp = w / Math.max(1, h);
        const invAsp = h / Math.max(1, w);

        const invScale = 1 / Math.max(st.scale, 0.15);
        const px = invX * invScale;
        const hasAngle = Math.abs(st.angle) > 0.001;
        const rad = hasAngle ? (st.angle * Math.PI) / 180 : 0;
        const angleCos = hasAngle ? Math.cos(rad) : 1;
        const angleSin = hasAngle ? Math.sin(rad) : 0;

        const baseW = Math.max(st.baseWidth, 0);
        const spanW = Math.max(st.flareSpan, 0) * 1.4;
        const curveP = Math.max(st.flareCurve, 0);
        const invMorph = Math.max(0, Math.min(1, st.invertFunnel));

        const curvePinch = smoothstepCpu(0.02, 0.18, curveP);
        const topPinch =
          (1 - smoothstepCpu(0, 0.015, invMorph)) *
          (1 - smoothstepCpu(0, 0.008, baseW)) *
          curvePinch;
        const botPinch =
          smoothstepCpu(0.985, 1, invMorph) *
          (1 - smoothstepCpu(0, 0.008, baseW)) *
          curvePinch;
        const topApexWeight =
          (1 - smoothstepCpu(0, 0.22, invMorph)) *
          (1 - smoothstepCpu(0, 0.12, baseW)) *
          curvePinch;
        const botApexWeight =
          smoothstepCpu(0.78, 1, invMorph) *
          (1 - smoothstepCpu(0, 0.12, baseW)) *
          curvePinch;

        const countClamped = Math.max(1, Math.min(24, st.count));
        const blurAmt = Math.max(0, Math.min(4, st.blur));
        const crossBlur = smoothstepCpu(0.09, 2.5, blurAmt);
        const coreHeat = Math.max(0, Math.min(1, st.coreHeat));
        const outerEdge = Math.max(0, Math.min(2.5, st.outerEdge));
        const centreSeam = Math.max(0, Math.min(1, st.centreSeam));
        const seamW = Math.max(st.seamWidth, px * 1.1) * (1 + crossBlur * 6.0);
        const vCycles = 3.25 / Math.max(st.runStretch, 0.2);
        const blurSmooth = Math.max(0, Math.min(1, blurAmt * 2.2));
        const outerFeather = Math.max(
          px * 1.35,
          st.edgeSoftness * 0.18 + (1 - st.clipBlur) * blurAmt * 0.14
        );
        const ditherGap = Math.max(0, Math.min(0.85, st.ditherGap));
        const rawCellPx = Math.max(1, st.ditherPixelSize) * dprScale;
        const ditherCellPx = Math.min(
          256,
          ditherGap > 0.001 ? Math.max(2, rawCellPx) : Math.max(1, rawCellPx)
        );

        glCtx.uniform2f(locs.invResolution, invX, invY);
        glCtx.uniform2f(locs.aspectVec, asp, invAsp);
        glCtx.uniform4f(locs.transform, st.offsetX, st.offsetY, invScale, px);
        glCtx.uniform3f(locs.angleVec, angleCos, angleSin, hasAngle ? 1 : 0);
        glCtx.uniform4f(locs.shapeParams, baseW, spanW, curveP, invMorph);
        glCtx.uniform4f(locs.pinchWeights, topPinch, botPinch, topApexWeight, botApexWeight);

        glCtx.uniform3f(locs.background, st.bgR, st.bgG, st.bgB);
        glCtx.uniform3fv(locs.colors, buf);
        glCtx.uniform1i(locs.colorCount, colorCount);
        glCtx.uniform3f(locs.deepStop, lastR * 0.62, lastG * 0.62, lastB * 0.62);
        glCtx.uniform3f(
          locs.seamTint,
          (lastR * 0.65 + st.c0R * 0.35) * 0.72,
          (lastG * 0.65 + st.c0G * 0.35) * 0.72,
          (lastB * 0.65 + st.c0B * 0.35) * 0.72
        );

        glCtx.uniform4f(locs.lineParams, countClamped, crossBlur, coreHeat, st.strokeWidth);
        glCtx.uniform4f(locs.edgeParams, outerEdge, centreSeam, seamW, st.bandSkew);
        glCtx.uniform4f(locs.runParams, vCycles, st.runSpread, st.runJitter, st.phaseOffset);
        glCtx.uniform4f(locs.lookParams, st.motionMode, st.hollow, st.gain, blurSmooth);
        glCtx.uniform4f(locs.blurGlowParams, outerFeather, st.clipBlur, st.glow, st.blowOut);
        glCtx.uniform4f(locs.effectParams, st.edgeSoftness, st.sway, st.dither, st.glass);
        glCtx.uniform4f(locs.colorGradeParams, st.air, st.lightness, st.contrast, st.saturation);
        glCtx.uniform3f(locs.grainBlur, st.grain, blurAmt, Math.max(0, Math.min(1, st.opacity)));
        glCtx.uniform2f(locs.ditherParams, ditherCellPx, ditherGap);
      };

      const uploadPackedUniforms = (st: AnimState) => {
        uploadPackedUniformsTo(
          gl,
          u,
          st,
          Math.max(1, Math.round(1 / invResX)),
          Math.max(1, Math.round(1 / invResY)),
          currentDpr,
          colorArray
        );
      };

      const drawFrame = (dtSec: number, force = false) => {
        if (disposed || contextLost) return;
        if (!force && (!isInViewport || !isTabVisible)) return;

        // Step built-in zero-dependency ease tween when GSAP is absent
        const fbTween = fallbackTweenRef.current;
        if (fbTween) {
          fbTween.elapsed += Math.max(dtSec, 0);
          const uProg = fbTween.duration <= 0 ? 1 : Math.min(1, fbTween.elapsed / fbTween.duration);
          const eased = evaluateEase(fbTween.ease, uProg);
          const stateRec = animStateRef.current as unknown as Record<string, number>;
          for (const k of Object.keys(fbTween.end)) {
            stateRec[k] = fbTween.start[k] + (fbTween.end[k] - fbTween.start[k]) * eased;
          }
          uniformsDirtyRef.current = true;
          needsRenderRef.current = true;
          fbTween.onUpdate?.();
          if (uProg >= 1) {
            const doneCb = fbTween.onComplete;
            fallbackTweenRef.current = null;
            activeTweensRef.current = 0;
            doneCb?.();
          }
        }

        const st = animStateRef.current;
        const isAnimatingTime =
          manualProgressRef.current === null &&
          !imperativePausedRef.current &&
          st.effectiveTimeScale > 0.0001;

        // Smart idle sleep: 0% GPU/CPU cost when paused/static and no tween is running!
        if (
          !force &&
          !isAnimatingTime &&
          !needsRenderRef.current &&
          !uniformsDirtyRef.current &&
          activeTweensRef.current === 0 &&
          !fallbackTweenRef.current &&
          !externalStateExposedRef.current
        ) {
          return;
        }
        needsRenderRef.current = false;

        if (manualProgressRef.current !== null) {
          cyclePhaseRef.current = manualProgressRef.current;
          runPhaseRef.current = manualProgressRef.current * st.runSpeed * st.runDirection;
        } else if (isAnimatingTime) {
          const nextPhases = advancePhaseState({
            runPhase: runPhaseRef.current,
            cyclePhase: cyclePhaseRef.current,
            dtSec,
            effectiveTimeScale: st.effectiveTimeScale,
            runSpeed: st.runSpeed,
            period: st.period,
            runDirection: st.runDirection,
          });
          runPhaseRef.current = nextPhases.runPhase;
          cyclePhaseRef.current = nextPhases.cyclePhase;
        }

        // Dirty-checked uniform upload: skips 18 packed uniforms on steady-state 60fps frames!
        if (
          force ||
          uniformsDirtyRef.current ||
          activeTweensRef.current > 0 ||
          externalStateExposedRef.current
        ) {
          uploadPackedUniforms(st);
          uniformsDirtyRef.current = false;
        }

        const breatheWave = st.breathe > 0.0005 ? Math.sin(cyclePhaseRef.current * Math.PI * 2) : 0;
        const breatheScale = 1 + breatheWave * 0.12 * st.breathe;
        const breatheLight = 1 + breatheWave * 0.18 * st.breathe;

        gl.uniform1f(u.runPhase, runPhaseRef.current);
        gl.uniform1f(u.cyclePhase, cyclePhaseRef.current);
        gl.uniform2f(u.breatheVec, breatheScale, breatheLight);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (isSoftwareGl) {
          gl.finish();
        }
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
      };
      const onContextRestored = () => {
        contextLost = false;
        gl.useProgram(program);
        uniformsDirtyRef.current = true;
        resize();
        drawFrame(0, true);
      };
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      // Paint first frame immediately
      drawFrame(0, true);

      const startSoftwareLoop = () => {
        const step = () => {
          if (disposed) return;
          const now = performance.now();
          const dt = Math.min((now - lastFrameMs) / 1000, 0.16);
          lastFrameMs = now;
          drawFrame(dt);
          softwareTimerId = window.setTimeout(() => {
            if (!disposed) rafId = requestAnimationFrame(step);
          }, 180);
        };
        softwareTimerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(step);
        }, 180);
      };

      const startFallbackRaf = () => {
        if (isSoftwareGl) {
          startSoftwareLoop();
          return;
        }
        const step = (now: number) => {
          if (disposed) return;
          const dt = Math.min((now - lastFrameMs) / 1000, 0.1);
          lastFrameMs = now;
          drawFrame(dt);
          rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
      };

      const { gsap: resolvedGsap, source } = resolveGsapInstance({ gsapInstance });
      gsapRef.current = resolvedGsap;
      setGsapSource(source);
      activeGsap = resolvedGsap;

      if (isSoftwareGl) {
        // Pace CPU software WebGL with afterDraw timer while keeping GSAP for all tweens
        startSoftwareLoop();
      } else {
        gsapTickerFn = (_time: number, deltaTimeMs: number) => {
          if (disposed) return;
          const dtSec = Math.min(Math.max(deltaTimeMs, 0) / 1000, 0.1);
          drawFrame(dtSec);
        };
        resolvedGsap.ticker.add(gsapTickerFn);
      }
      onReadyRef.current?.(handleRef.current);

      // High-resolution offscreen WebGL snapshot renderer (up to 8K native on GPU)
      renderExportRef.current = (targetW: number, targetH: number): HTMLCanvasElement | null => {
        if (disposed || contextLost) return null;
        const st = animStateRef.current;

        const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | number[] | null;
        const maxRb = (gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number) || 4096;
        let maxW = Math.min(maxViewport?.[0] ?? maxRb, maxRb);
        let maxH = Math.min(maxViewport?.[1] ?? maxRb, maxRb);
        if (isSoftwareGl) {
          maxW = Math.min(maxW, 2048);
          maxH = Math.min(maxH, 2048);
        }

        const clampScale = Math.min(
          1,
          Math.max(1, maxW) / Math.max(1, targetW),
          Math.max(1, maxH) / Math.max(1, targetH)
        );
        const renderW = Math.max(1, Math.round(targetW * clampScale));
        const renderH = Math.max(1, Math.round(targetH * clampScale));

        const exportDprScale = Math.max(1, renderH / 900);
        const breatheWave =
          st.breathe > 0.0005 ? Math.sin(cyclePhaseRef.current * Math.PI * 2) : 0;
        const breatheScale = 1 + breatheWave * 0.12 * st.breathe;
        const breatheLight = 1 + breatheWave * 0.18 * st.breathe;

        const copyCanvas = document.createElement('canvas');
        copyCanvas.width = renderW;
        copyCanvas.height = renderH;
        const copyCtx = copyCanvas.getContext('2d', { alpha: false });
        if (!copyCtx) return null;

        // Try dedicated temporary offscreen WebGL canvas first (zero viewport flicker)
        const offGlCanvas = document.createElement('canvas');
        offGlCanvas.width = renderW;
        offGlCanvas.height = renderH;
        const glOff = offGlCanvas.getContext('webgl', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
        });

        if (glOff) {
          const vsOff = compileShader(glOff, glOff.VERTEX_SHADER, VERTEX_SHADER_SRC);
          const fsOff = compileShader(glOff, glOff.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
          const progOff = vsOff && fsOff ? glOff.createProgram() : null;
          let rendered = false;

          if (vsOff && fsOff && progOff) {
            glOff.attachShader(progOff, vsOff);
            glOff.attachShader(progOff, fsOff);
            glOff.linkProgram(progOff);

            if (glOff.getProgramParameter(progOff, glOff.LINK_STATUS)) {
              glOff.useProgram(progOff);
              const vBufOff = glOff.createBuffer();
              glOff.bindBuffer(glOff.ARRAY_BUFFER, vBufOff);
              glOff.bufferData(
                glOff.ARRAY_BUFFER,
                new Float32Array([-1, -1, 3, -1, -1, 3]),
                glOff.STATIC_DRAW
              );
              const aPosOff = glOff.getAttribLocation(progOff, 'aPosition');
              glOff.enableVertexAttribArray(aPosOff);
              glOff.vertexAttribPointer(aPosOff, 2, glOff.FLOAT, false, 0, 0);

              const uOff: UniformLocations = {
                runPhase: glOff.getUniformLocation(progOff, 'uRunPhase'),
                cyclePhase: glOff.getUniformLocation(progOff, 'uCyclePhase'),
                breatheVec: glOff.getUniformLocation(progOff, 'uBreatheVec'),
                invResolution: glOff.getUniformLocation(progOff, 'uInvResolution'),
                aspectVec: glOff.getUniformLocation(progOff, 'uAspectVec'),
                transform: glOff.getUniformLocation(progOff, 'uTransform'),
                angleVec: glOff.getUniformLocation(progOff, 'uAngleVec'),
                shapeParams: glOff.getUniformLocation(progOff, 'uShapeParams'),
                pinchWeights: glOff.getUniformLocation(progOff, 'uPinchWeights'),
                background: glOff.getUniformLocation(progOff, 'uBackground'),
                colors: glOff.getUniformLocation(progOff, 'uColors'),
                colorCount: glOff.getUniformLocation(progOff, 'uColorCount'),
                deepStop: glOff.getUniformLocation(progOff, 'uDeepStop'),
                seamTint: glOff.getUniformLocation(progOff, 'uSeamTint'),
                lineParams: glOff.getUniformLocation(progOff, 'uLineParams'),
                edgeParams: glOff.getUniformLocation(progOff, 'uEdgeParams'),
                runParams: glOff.getUniformLocation(progOff, 'uRunParams'),
                lookParams: glOff.getUniformLocation(progOff, 'uLookParams'),
                blurGlowParams: glOff.getUniformLocation(progOff, 'uBlurGlowParams'),
                effectParams: glOff.getUniformLocation(progOff, 'uEffectParams'),
                colorGradeParams: glOff.getUniformLocation(progOff, 'uColorGradeParams'),
                grainBlur: glOff.getUniformLocation(progOff, 'uGrainBlur'),
                ditherParams: glOff.getUniformLocation(progOff, 'uDitherParams'),
              };

              glOff.viewport(0, 0, renderW, renderH);
              uploadPackedUniformsTo(
                glOff,
                uOff,
                st,
                renderW,
                renderH,
                exportDprScale,
                new Float32Array(24)
              );
              glOff.uniform1f(uOff.runPhase, runPhaseRef.current);
              glOff.uniform1f(uOff.cyclePhase, cyclePhaseRef.current);
              glOff.uniform2f(uOff.breatheVec, breatheScale, breatheLight);
              glOff.drawArrays(glOff.TRIANGLES, 0, 3);
              glOff.finish();

              copyCtx.drawImage(offGlCanvas, 0, 0, renderW, renderH);
              rendered = true;
              glOff.deleteBuffer(vBufOff);
            }
          }

          if (progOff) glOff.deleteProgram(progOff);
          if (vsOff) glOff.deleteShader(vsOff);
          if (fsOff) glOff.deleteShader(fsOff);
          glOff.getExtension('WEBGL_lose_context')?.loseContext();
          offGlCanvas.width = 0;
          offGlCanvas.height = 0;

          if (rendered) return copyCanvas;
        }

        // Fallback: reuse live WebGL context synchronously, then restore viewport immediately
        const prevW = canvas.width;
        const prevH = canvas.height;
        canvas.width = renderW;
        canvas.height = renderH;
        gl.viewport(0, 0, renderW, renderH);
        uploadPackedUniformsTo(gl, u, st, renderW, renderH, exportDprScale, colorArray);
        gl.uniform1f(u.runPhase, runPhaseRef.current);
        gl.uniform1f(u.cyclePhase, cyclePhaseRef.current);
        gl.uniform2f(u.breatheVec, breatheScale, breatheLight);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.finish();
        copyCtx.drawImage(canvas, 0, 0, renderW, renderH);

        canvas.width = prevW;
        canvas.height = prevH;
        invResX = 1 / Math.max(1, prevW);
        invResY = 1 / Math.max(1, prevH);
        aspect = prevW / Math.max(1, prevH);
        invAspect = prevH / Math.max(1, prevW);
        gl.viewport(0, 0, prevW, prevH);
        uniformsDirtyRef.current = true;
        drawFrame(0, true);
        return copyCanvas;
      };

      return () => {
        disposed = true;
        renderExportRef.current = null;
        fallbackTweenRef.current = null;
        ro.disconnect();
        if (io) io.disconnect();
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        if (rafId) cancelAnimationFrame(rafId);
        if (softwareTimerId) clearTimeout(softwareTimerId);
        if (activeGsap && gsapTickerFn) {
          activeGsap.ticker.remove(gsapTickerFn);
          activeGsap.killTweensOf(animStateRef.current);
        }
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        gl.deleteBuffer(vertexBuf);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      };
    }, [gsapInstance, maxDpr]);

    return (
      <div
        ref={containerRef}
        data-testid="light-trail"
        data-gsap-loaded={String(gsapLoaded)}
        data-gsap-source={gsapSource}
        data-reduced-motion={String(isReducedMotionActive)}
        data-paused={String(config.paused)}
        data-motion={config.motion}
        data-clip-blur={String(config.clipBlur)}
        data-run-direction={config.runDirection}
        data-invert-funnel={config.invertFunnel.toFixed(2)}
        className={className}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          backgroundColor: config.background,
          ...style,
        }}
      >
        {webglUnavailable ? (
          <div
            aria-label="Light trail visual fallback"
            style={{
              position: 'absolute',
              inset: 0,
              background: `radial-gradient(ellipse 65% 95% at 50% 95%, ${config.colors[2] ?? '#FFF2D6'} 0%, ${config.colors[1] ?? '#F7A44C'} 28%, ${config.colors[0] ?? '#D9481E'} 55%, ${config.background} 82%)`,
            }}
          />
        ) : (
          <canvas
            ref={canvasRef}
            aria-label="Animated perspective fan light trail"
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
            }}
          />
        )}
      </div>
    );
  }
);

export default LightTrail;
