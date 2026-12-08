import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePhaseState,
  computeDitherCellMask,
  computeFanHalfWidth,
  computeFunnelEndMask,
  computeOpticalSkewSign,
  computeOpticalVertical,
  computeScaledCoords,
  computeWedgeCell,
  DEFAULT_LIGHT_TRAIL_PROPS,
  evaluateEase,
  motionModeToIndex,
  normalizeGradientStops,
  parseHexToRgb,
  resolveEffectiveTimeScale,
  resolveGsapInstance,
  serializeLightTrailJsx,
} from './light-trail';

test('parseHexToRgb parses 6-digit and 3-digit hex codes accurately', () => {
  const [r, g, b] = parseHexToRgb('#0a1030');
  assert.ok(Math.abs(r - 10 / 255) < 1e-6);
  assert.ok(Math.abs(g - 16 / 255) < 1e-6);
  assert.ok(Math.abs(b - 48 / 255) < 1e-6);

  const [r3, g3, b3] = parseHexToRgb('#fff');
  assert.deepEqual([r3, g3, b3], [1, 1, 1]);

  const fallback = parseHexToRgb('not-a-color', [0.1, 0.2, 0.3]);
  assert.deepEqual(fallback, [0.1, 0.2, 0.3]);
});

test('normalizeGradientStops falls back cleanly and caps at 8 stops', () => {
  const def = normalizeGradientStops(undefined);
  assert.equal(def.length, 4);

  const tooShort = normalizeGradientStops(['#ffffff']);
  assert.equal(tooShort.length, 4);

  const capped = normalizeGradientStops([
    '#111111', '#222222', '#333333', '#444444',
    '#555555', '#666666', '#777777', '#888888',
    '#999999', '#aaaaaa',
  ]);
  assert.equal(capped.length, 8);
});

test('computeFanHalfWidth supports continuous normal, hourglass, and inverted funnel morphing', () => {
  const { baseWidth, flareSpan, flareCurve } = DEFAULT_LIGHT_TRAIL_PROPS;
  const topNormal = computeFanHalfWidth(0, baseWidth, flareSpan, flareCurve, 0);
  const midNormal = computeFanHalfWidth(0.5, baseWidth, flareSpan, flareCurve, 0);
  const edgeNormal = computeFanHalfWidth(0.76, baseWidth, flareSpan, flareCurve, 0);

  assert.ok(topNormal < 0.001, 'Top apex should pinch to a sharp point when invertFunnel=0');
  assert.ok(midNormal > 0.2 && midNormal < 0.27, `Mid fan half-width expected ~0.23, got ${midNormal}`);
  assert.ok(edgeNormal > 0.45 && edgeNormal < 0.55, `Fan should reach viewport edges around v=0.76, got ${edgeNormal}`);

  const topInverted = computeFanHalfWidth(0, baseWidth, flareSpan, flareCurve, 1);
  const botInverted = computeFanHalfWidth(1, baseWidth, flareSpan, flareCurve, 1);
  assert.ok(topInverted > 0.65, `Inverted funnel should be wide at top, got ${topInverted}`);
  assert.ok(botInverted < 0.001, `Inverted funnel should pinch to a point at bottom, got ${botInverted}`);

  const topHourglass = computeFanHalfWidth(0, baseWidth, flareSpan, flareCurve, 0.5);
  const midHourglass = computeFanHalfWidth(0.5, baseWidth, flareSpan, flareCurve, 0.5);
  const botHourglass = computeFanHalfWidth(1, baseWidth, flareSpan, flareCurve, 0.5);
  assert.ok(
    midHourglass < topHourglass && midHourglass < botHourglass,
    'Hourglass midpoint (invertFunnel=0.5) should pinch narrower than top and bottom'
  );
});

test('computeWedgeCell maps center symmetric chevron (cell 0) and full outer cells', () => {
  const center = computeWedgeCell(0, 4.3);
  assert.equal(center.cell, 0);
  assert.equal(center.localF, 0);

  const cell0Edge = computeWedgeCell(0.11, 4.3);
  assert.equal(cell0Edge.cell, 0);
  assert.ok(cell0Edge.localF > 0.45 && cell0Edge.localF < 0.5);

  const cell1Start = computeWedgeCell(0.12, 4.3);
  assert.equal(cell1Start.cell, 1);
  assert.ok(cell1Start.localF >= 0 && cell1Start.localF < 0.1);

  const outerCell = computeWedgeCell(0.99, 4.3);
  assert.equal(outerCell.cell, 4);
});

test('resolveEffectiveTimeScale handles pause, static, and reduced-motion modes', () => {
  assert.deepEqual(
    resolveEffectiveTimeScale({
      paused: false,
      motion: 'solid-loop',
      timeScale: 1.5,
      reducedMotion: 'auto',
      systemPrefersReducedMotion: false,
      reducedMotionSpeed: 0,
    }),
    { effectiveTimeScale: 1.5, isReducedMotionActive: false }
  );

  assert.deepEqual(
    resolveEffectiveTimeScale({
      paused: false,
      motion: 'solid-loop',
      timeScale: 1.5,
      reducedMotion: 'auto',
      systemPrefersReducedMotion: true,
      reducedMotionSpeed: 0.1,
    }),
    { effectiveTimeScale: 0.15000000000000002, isReducedMotionActive: true }
  );

  assert.deepEqual(
    resolveEffectiveTimeScale({
      paused: true,
      motion: 'solid-loop',
      timeScale: 2,
      reducedMotion: 'no-preference',
      systemPrefersReducedMotion: true,
      reducedMotionSpeed: 0,
    }),
    { effectiveTimeScale: 0, isReducedMotionActive: false }
  );

  assert.equal(motionModeToIndex('solid-loop'), 0);
  assert.equal(motionModeToIndex('pulse-chase'), 1);
  assert.equal(motionModeToIndex('wave-drift'), 2);
  assert.equal(motionModeToIndex('static'), 3);
});

test('serializeLightTrailJsx emits valid drop-in JSX containing invertFunnel, runDirection, offset, and clipBlur', () => {
  const jsx = serializeLightTrailJsx({
    ...DEFAULT_LIGHT_TRAIL_PROPS,
    invertFunnel: 1,
    runDirection: 'up',
  });
  assert.ok(jsx.includes('<LightTrail'));
  assert.ok(jsx.includes('background="#0e0908"'));
  assert.ok(jsx.includes('offsetX={0.000}'));
  assert.ok(jsx.includes('offsetY={0.000}'));
  assert.ok(jsx.includes('invertFunnel={1.000}'));
  assert.ok(jsx.includes('opacity={1.000}'));
  assert.ok(jsx.includes('runDirection="up"'));
  assert.ok(jsx.includes('clipBlur={true}'));
  assert.ok(jsx.includes('edgeSoftness={0.000}'));
  assert.ok(jsx.includes('bandSkew={0.000}'));
  assert.equal(DEFAULT_LIGHT_TRAIL_PROPS.bandSkew, 0);
});

test('advancePhaseState integrates continuously with zero strobe jump on speed or direction change', () => {
  // Simulate state after long runtime (e.g. phase already at 250 cycles)
  const afterSpeedJump = advancePhaseState({
    runPhase: 250.0,
    cyclePhase: 90.0,
    dtSec: 1 / 60,
    effectiveTimeScale: 1.0,
    runSpeed: 4.0,
    period: 2.0,
    runDirection: 1,
  });
  const deltaSpeed = Math.abs(afterSpeedJump.runPhase - 250.0);
  assert.ok(deltaSpeed > 0 && deltaSpeed < 0.05, `Expected tiny smooth delta, got ${deltaSpeed}`);

  // Flip direction to -1: phase should gently step backward, NEVER jump to -250!
  const afterReverse = advancePhaseState({
    runPhase: afterSpeedJump.runPhase,
    cyclePhase: afterSpeedJump.cyclePhase,
    dtSec: 1 / 60,
    effectiveTimeScale: 1.0,
    runSpeed: 2.72,
    period: 7.47,
    runDirection: -1,
  });
  assert.ok(afterReverse.runPhase < afterSpeedJump.runPhase, 'Phase should reverse smoothly');
  assert.ok(
    Math.abs(afterReverse.runPhase - afterSpeedJump.runPhase) < 0.01,
    'Reversing direction must not cause a phase jump'
  );
});

test('computeOpticalVertical is strictly monotonic and C-smooth across v=0.5 with zero seam', () => {
  for (const inv of [0, 0.25, 0.5, 0.75, 1]) {
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const v = i / 20;
      const cur = computeOpticalVertical(v, inv);
      assert.ok(cur > prev, `Expected strictly increasing optical depth at inv=${inv}, v=${v}`);
      prev = cur;
    }

    // Verify smooth derivative across equator v = 0.5 (no abs() V-kink!)
    const eps = 0.001;
    const dLeft = (computeOpticalVertical(0.5, inv) - computeOpticalVertical(0.5 - eps, inv)) / eps;
    const dRight = (computeOpticalVertical(0.5 + eps, inv) - computeOpticalVertical(0.5, inv)) / eps;
    assert.ok(
      Math.abs(dLeft - dRight) < 0.01,
      `Expected smooth derivative at v=0.5 for inv=${inv}, got dLeft=${dLeft}, dRight=${dRight}`
    );
  }

  assert.equal(computeOpticalSkewSign(0), 1);
  assert.equal(computeOpticalSkewSign(0.5), 0);
  assert.equal(computeOpticalSkewSign(1), -1);
});

test('computeFunnelEndMask and computeOpticalVertical stay seamless past v < 0 and v > 1 when morphing funnel', () => {
  // User repro: offsetY = 0.275, scale = 0.74 -> top of viewport has v = -0.3716
  // At 67%..98% invertFunnel, the top mouth is open and MUST NOT be cut off or dimmed!
  for (const inv of [0.1, 0.5, 0.67, 0.68, 0.69, 0.77, 0.95, 1.0]) {
    assert.equal(
      computeFunnelEndMask(-0.25, inv, 0),
      1,
      `Open top mouth must stay full opacity (1.0) for v < 0 at invertFunnel=${inv}`
    );
  }

  // Only at true top needle apex (inv = 0, baseWidth = 0) should v < 0 terminate cleanly
  assert.equal(computeFunnelEndMask(-0.25, 0, 0), 0);
  assert.equal(computeFunnelEndMask(0.25, 0, 0), 1);

  // Only at true bottom needle apex (inv = 1, baseWidth = 0) should v > 1 terminate cleanly
  assert.equal(computeFunnelEndMask(1.25, 1, 0), 0);
  assert.equal(computeFunnelEndMask(1.25, 0.77, 0), 1);

  // Optical vertical depth stays strictly increasing and C1-smooth across v = 0 and v = 1
  for (const inv of [0, 0.5, 0.77, 1]) {
    let prev = -Infinity;
    for (let i = -10; i <= 30; i++) {
      const v = i / 20; // -0.5 .. 1.5
      const cur = computeOpticalVertical(v, inv);
      assert.ok(cur > prev, `Expected strictly increasing optical depth at inv=${inv}, v=${v}`);
      prev = cur;
    }

    const eps = 0.0005;
    const d0Left = (computeOpticalVertical(0, inv) - computeOpticalVertical(-eps, inv)) / eps;
    const d0Right = (computeOpticalVertical(eps, inv) - computeOpticalVertical(0, inv)) / eps;
    assert.ok(
      Math.abs(d0Left - d0Right) < 0.05,
      `Expected smooth derivative across v=0 for inv=${inv}, got d0Left=${d0Left}, d0Right=${d0Right}`
    );
  }
});

test('computeScaledCoords preserves exact scale and shape symmetry across invertFunnel 0 -> 1', () => {
  const baseWidth = 0.08;
  const flareSpan = 0.85;
  const flareCurve = 2.3;
  const scale = 0.74;

  // At any vertical screen sample y (uvY = 1 - y), inverting the funnel MUST produce
  // the exact mirrored screen half-width at (1 - y), preserving scale & shape 1:1!
  for (const y of [0.15, 0.3, 0.5, 0.7, 0.85]) {
    const normalCoord = computeScaledCoords(0.5, 1 - y, 0, 0, scale);
    const invertedCoord = computeScaledCoords(0.5, y, 0, 0, scale); // mirrored pixel (1 - y)

    const wNormalScreen =
      scale * computeFanHalfWidth(normalCoord.v, baseWidth, flareSpan, flareCurve, 0);
    const wInvertedScreen =
      scale * computeFanHalfWidth(invertedCoord.v, baseWidth, flareSpan, flareCurve, 1);

    assert.ok(
      Math.abs(wNormalScreen - wInvertedScreen) < 1e-6,
      `Expected identical mirrored width at y=${y}: normal=${wNormalScreen}, inverted=${wInvertedScreen}`
    );
  }

  // Shrinking scale from 1.0 -> 0.5 must halve screen width at canvas center (y=0.5), NOT enlarge it!
  const cFull = computeScaledCoords(0.5, 0.5, 0, 0, 1.0);
  const cHalf = computeScaledCoords(0.5, 0.5, 0, 0, 0.5);
  const wFull = 1.0 * computeFanHalfWidth(cFull.v, baseWidth, flareSpan, flareCurve, 0);
  const wHalf = 0.5 * computeFanHalfWidth(cHalf.v, baseWidth, flareSpan, flareCurve, 0);
  assert.ok(
    Math.abs(wHalf - wFull * 0.5) < 1e-6,
    `Expected scale=0.5 to halve screen width at center: wFull=${wFull}, wHalf=${wHalf}`
  );
});

test('flareCurve=0 and flareSpan=0 produce completely straight parallel ribbons without apex cutoff', () => {
  const expectedStraightW = 0.57 * 1.4;
  for (const inv of [0, 0.5, 1]) {
    for (const v of [-0.2, 0, 0.25, 0.5, 0.75, 1, 1.2]) {
      const w = computeFanHalfWidth(v, 0, 0.57, 0, inv);
      assert.ok(
        Math.abs(w - expectedStraightW) < 1e-6,
        `Expected constant straight half-width ${expectedStraightW} at inv=${inv}, v=${v}, got ${w}`
      );
      assert.equal(
        computeFunnelEndMask(v, inv, 0, 1 / 1440, 0),
        1,
        `Straight parallel columns (flareCurve=0) must never pinch-clip at inv=${inv}, v=${v}`
      );
    }
  }

  // flareSpan=0 with baseWidth > 0 is also completely straight
  for (const v of [0, 0.5, 1]) {
    assert.ok(Math.abs(computeFanHalfWidth(v, 0.25, 0, 1.75, 0) - 0.25) < 1e-6);
  }
});

test('computeDitherCellMask carves crisp inter-pixel gaps and serializeLightTrailJsx emits dither & high blur props', () => {
  // Zero gap: full solid cell everywhere
  assert.equal(computeDitherCellMask(0.02, 0.02, 8, 0), 1);
  assert.equal(computeDitherCellMask(0.5, 0.5, 8, 0), 1);

  // Active gap: center is fully lit, outer border is cleanly carved to background
  assert.equal(computeDitherCellMask(0.5, 0.5, 10, 0.4), 1);
  assert.equal(computeDitherCellMask(0.02, 0.5, 10, 0.4), 0);
  assert.equal(computeDitherCellMask(0.5, 0.98, 10, 0.4), 0);

  const jsx = serializeLightTrailJsx({
    ...DEFAULT_LIGHT_TRAIL_PROPS,
    flareCurve: 0,
    blur: 2.4,
    dither: 0.75,
    ditherPixelSize: 10,
    ditherGap: 0.35,
  });
  assert.ok(jsx.includes('flareCurve={0.000}'));
  assert.ok(jsx.includes('blur={2.400}'));
  assert.ok(jsx.includes('dither={0.750}'));
  assert.ok(jsx.includes('ditherPixelSize={10.0}'));
  assert.ok(jsx.includes('ditherGap={0.350}'));
});

test('resolveGsapInstance prioritizes explicit gsapInstance prop over bundled npm gsap', () => {
  const propGsap = {
    tag: 'prop',
    to: () => ({}),
    set: () => ({}),
    killTweensOf: () => {},
    ticker: { add: () => {}, remove: () => {} },
  };

  const r1 = resolveGsapInstance({ gsapInstance: propGsap });
  assert.equal(r1.source, 'prop');
  assert.equal(r1.gsap, propGsap);

  const r2 = resolveGsapInstance();
  assert.equal(r2.source, 'npm');
  assert.equal(typeof r2.gsap.to, 'function');
});

test('evaluateEase produces accurate boundaries and curves for built-in zero-dependency tweening', () => {
  for (const ease of ['none', 'power1.inOut', 'power2.inOut', 'power3.out', 'sine.inOut', 'expo.out', 'circ.inOut', 'back.out', 'elastic.out', 'bounce.out']) {
    assert.ok(Math.abs(evaluateEase(ease, 0)) < 1e-6, `${ease} at 0 should be 0`);
    assert.ok(Math.abs(evaluateEase(ease, 1) - 1) < 1e-6, `${ease} at 1 should be 1`);
  }
  assert.equal(evaluateEase('none', 0.35), 0.35);
  assert.ok(evaluateEase('power2.out', 0.5) > 0.8);
  assert.ok(evaluateEase('back.out', 0.6) > 1.0, 'back.out should overshoot > 1 before settling');
});

