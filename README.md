# LightTrail (`light-trail.tsx`)

A single-file, drop-in WebGL light-trail component for React. **Zero required npm dependencies** (only `react`). GSAP is resolved npm-first (`gsapInstance={gsap}` prop, local `import('gsap')`, or `window.gsap`), falls back to a built-in zero-dependency GSAP-ease tween engine when GSAP is absent, and **never contacts external CDNs** by default (`allowGsapCdn={false}`).

## Usage

Copy `src/light-trail.tsx` into your project and drop it into any sized container:

```tsx
import gsap from 'gsap'; // optional: if installed via `npm i gsap`
import { LightTrail } from './light-trail';

export function HeroBg() {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh' }}>
      <LightTrail
        gsapInstance={gsap}  // optional; falls back to npm / window.gsap / built-in engine
        allowGsapCdn={false} // default: false (zero CDN requests; set true to opt in)
        background="#0e0908"
        colors={['#D9481E', '#F7A44C', '#FFF2D6', '#5C190B']}
        invertFunnel={0}     // 0 = normal funnel, 0.5 = hourglass, 1 = inverted funnel
        flareCurve={1.75}    // 0 = completely straight columns, 0..50 = curve steepness
        runDirection="down"  // 'down' | 'up'
        blur={0.08}          // 0..3 multi-scale Gaussian blur
        clipBlur={true}      // true = keep blur clipped inside trail edges
        dither={0}           // 0..1 Bayer pixel dither (applied to trail only, never background)
        reducedMotion="auto" // 'auto' | 'reduce' | 'no-preference'
      />
    </div>
  );
}
```

## GSAP Resolution Order

1. **`gsapInstance` prop** (`import gsap from 'gsap'` — recommended for Vite / Next.js / Webpack)
2. **Local `gsap` npm package** (optional dynamic import — builds cleanly even when `gsap` is not installed)
3. **`window.gsap`**
4. **Optional CDN fallback** — loaded **only** when `allowGsapCdn={true}`
5. **Built-in zero-dependency engine** — native GSAP-compatible ease curves (`power1..4`, `sine`, `expo`, `circ`, `back`, `elastic`, `bounce`) with zero network calls

## Key Props

| Prop | Default | Description |
| --- | --- | --- |
| `background` | `'#0e0908'` | Background colour (hex) |
| `colors` | 4 hex stops | Gradient stops (2–8 colours) |
| `invertFunnel` | `0` | Seamless morph: `0` normal funnel → `0.5` hourglass → `1` inverted funnel |
| `runDirection` | `'down'` | Gradient flow direction (`'down'` \| `'up'`) |
| `offsetX` / `offsetY` / `scale` | `0` / `0` / `1` | Position offset (`-0.5..0.5`) and uniform scale |
| `phaseOffset` | `0` | Gradient phase offset |
| `count` / `flareSpan` / `flareCurve` | `4.3` / `0.57` / `1.75` | Ribbon count, opening span (`0..2`), curve (`0` = straight, `0..50`) |
| `opacity` | `1` | Curve opacity (`0..1`) |
| `runSpeed` / `runStretch` / `runSpread` / `runJitter` | `2.72` / `2.12` / `0.388` / `0.65` | Flow speed, stretch, per-band spread, and organic jitter |
| `blur` / `clipBlur` / `edgeSoftness` | `0.08` / `true` / `0` | Multi-scale Gaussian blur (`0..3`), edge clipping, and outer feathering |
| `dither` / `ditherPixelSize` / `ditherGap` | `0` / `4` / `0` | Trail-only Bayer 4×4 dither (`0..1`), cell size (`1..32` px), and inter-pixel gap (`0..0.85`) |
| `timeScale` / `paused` / `progress` | `1` / `false` / `undefined` | Playback speed, pause toggle, or manual timeline progress (`0..1`, e.g. ScrollTrigger) |
| `reducedMotion` / `reducedMotionSpeed` | `'auto'` / `0` | `prefers-reduced-motion` handling |
| `transitionDuration` | `0.35` | Duration (seconds) for prop change transitions |
| `gsapInstance` / `allowGsapCdn` | `undefined` / `false` | Pass local npm GSAP; opt in or completely disable CDN fallback |

## Imperative Animation & Capture (`ref`)

Prop updates animate automatically, or you can drive transitions directly via `ref` (use the **Animate** tab in the Controls panel to build multi-step timelines and copy ready-to-use GSAP code):

```tsx
const ref = useRef<LightTrailHandle>(null);

// Morph into inverted straight columns with heavy blur and pixel dither
ref.current?.animateTo(
  { invertFunnel: 1, flareCurve: 0, blur: 1.6, dither: 0.7, ditherPixelSize: 8, ditherGap: 0.25 },
  { duration: 1.2, ease: 'power3.inOut' }
);

// Speed, pause, and tween control
ref.current?.setTimeScale(0.3, 0.5);
ref.current?.killTweens();

// High-resolution offscreen capture (1080p, 4K, 6K, 8K)
const snapshotCanvas = ref.current?.renderFrameToCanvas(3840, 2160);
```

For ScrollTrigger integration, bind `progress` (`0..1`) or call `ref.current?.setProgress(self.progress)` inside `onUpdate`.

## Interactive Studio Controls

- **Controls**: Full shader tuning, 8 curated gradient palettes, individual stop removal/addition, double-click any range slider to reset to its default, and browser `localStorage` Saved Presets.
- **Mockup**: True half-canvas editorial split-screen preview (`Left`/`Right`, adjustable split width, optional dark-panel overlay).
- **Animate**: Multi-step keyframe sequencer with per-step GSAP easing, duration, hold, loop, yoyo, and one-click GSAP code export.
- **Export**: High-resolution still export in **PNG**, **WEBP**, or **JPG** at **1080p**, **4K**, **6K**, or **8K** — either canvas-only or composited with the Mockup layout.
