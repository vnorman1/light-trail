import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIGHT_TRAIL_PROPS } from '../light-trail';
import {
  GSAP_EASE_OPTIONS,
  computeEffectiveHoldMs,
  computeEffectiveStepDuration,
  computePlaybackOrder,
  createDefaultAnimationSteps,
  createStepFromConfig,
  diffLightTrailConfigs,
  duplicateStep,
  getNextPlaybackCursor,
  reorderSteps,
  serializeGsapSequenceCode,
  summarizeStepChanges,
} from './animation-sequencer';

test('default steps seed 3 distinct funnel keyframes without mutating defaults', () => {
  const steps = createDefaultAnimationSteps(DEFAULT_LIGHT_TRAIL_PROPS);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].config.invertFunnel, 0);
  assert.equal(steps[1].config.invertFunnel, 0.5);
  assert.equal(steps[2].config.invertFunnel, 1);
  assert.notEqual(steps[0].config.colors, DEFAULT_LIGHT_TRAIL_PROPS.colors);
});

test('computePlaybackOrder handles normal and yoyo ping-pong sequences', () => {
  assert.deepEqual(computePlaybackOrder(0, false), []);
  assert.deepEqual(computePlaybackOrder(1, true), [0]);
  assert.deepEqual(computePlaybackOrder(2, true), [0, 1]);
  assert.deepEqual(computePlaybackOrder(3, false), [0, 1, 2]);
  assert.deepEqual(computePlaybackOrder(3, true), [0, 1, 2, 1]);
  assert.deepEqual(computePlaybackOrder(4, true), [0, 1, 2, 3, 2, 1]);
});

test('getNextPlaybackCursor loops when loop=true and stops when loop=false', () => {
  assert.equal(getNextPlaybackCursor(0, 3, false), 1);
  assert.equal(getNextPlaybackCursor(2, 3, false), null);
  assert.equal(getNextPlaybackCursor(2, 3, true), 0);
  assert.equal(getNextPlaybackCursor(0, 0, true), null);
});

test('reorderSteps and duplicateStep preserve immutability and deep-clone colors', () => {
  const steps = createDefaultAnimationSteps(DEFAULT_LIGHT_TRAIL_PROPS);
  const reordered = reorderSteps(steps, 0, 2);
  assert.equal(reordered[2].id, steps[0].id);
  assert.equal(steps[0].id, 'seed-step-1');

  const duped = duplicateStep(steps, 1, 'dup-1');
  assert.equal(duped.length, 4);
  assert.equal(duped[2].id, 'dup-1');
  assert.notEqual(duped[2].config.colors, duped[1].config.colors);
});

test('effective duration and hold scale inversely with playbackRate', () => {
  assert.equal(computeEffectiveStepDuration(1.2, 2.0), 0.6);
  assert.equal(computeEffectiveStepDuration(1.0, 0.5), 2.0);
  assert.equal(computeEffectiveHoldMs(0.5, 2.0), 250);
  assert.equal(computeEffectiveHoldMs(0, 1.0), 0);
});

test('diffLightTrailConfigs and summarizeStepChanges capture changed properties accurately', () => {
  const step = createStepFromConfig(
    {
      ...DEFAULT_LIGHT_TRAIL_PROPS,
      invertFunnel: 0.75,
      offsetX: -0.4,
      opacity: 0.6,
      runDirection: 'up',
    },
    4,
    'elastic.out(1, 0.5)',
    'step-4'
  );
  const diff = diffLightTrailConfigs(DEFAULT_LIGHT_TRAIL_PROPS, step.config);
  assert.equal(diff.invertFunnel, 0.75);
  assert.equal(diff.offsetX, -0.4);
  assert.equal(diff.opacity, 0.6);
  assert.equal(diff.runDirection, 'up');
  assert.equal('count' in diff, false);

  const summary = summarizeStepChanges(step, DEFAULT_LIGHT_TRAIL_PROPS);
  assert.ok(summary.includes('Funnel 75%'));
  assert.ok(summary.some((s) => s.startsWith('Offset -0.40')));
  assert.ok(summary.includes('Opacity 60%'));
});

test('serializeGsapSequenceCode includes ease, duration, holdMs and loop flag', () => {
  const steps = createDefaultAnimationSteps(DEFAULT_LIGHT_TRAIL_PROPS);
  const loopCode = serializeGsapSequenceCode(steps, {
    loop: true,
    yoyo: true,
    playbackRate: 1,
  });
  assert.ok(loopCode.includes('power2.inOut'));
  assert.ok(loopCode.includes('expo.inOut'));
  assert.ok(loopCode.includes('trailRef.current.animateTo'));
  assert.ok(loopCode.includes("? i + 1 : 0"));

  const onceCode = serializeGsapSequenceCode(steps, {
    loop: false,
    yoyo: false,
    playbackRate: 1,
  });
  assert.ok(onceCode.includes("? i + 1 : null"));
  assert.ok(GSAP_EASE_OPTIONS.some((e) => e.value === 'elastic.out(1, 0.5)'));
  assert.ok(GSAP_EASE_OPTIONS.some((e) => e.value === 'none'));
});
