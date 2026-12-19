import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcUnit,
  calcClipRect,
  calcTrackMetrics,
  calcScrollState,
  calcCardRevealS,
  calcSpeedKmh,
  calcRecorderSample,
  lerp,
  calcHeroScrollProgress,
  calcParallaxMotion,
  isDarkTopbarActive,
  validateRegistrationInput,
} from './scroll-math';
import {getScrollFloatDelays} from './scroll-float';

test('unit u matches desktop and portrait phone formulas', () => {
  assert.equal(calcUnit(1440, 960), 1);
  assert.equal(calcUnit(1440, 900), 900 / 960);
  assert.equal(calcUnit(390, 844), 390 / 430);
  assert.equal(calcUnit(700, 900), 1.4);
});

test('clip rect places final band edge at 44.8% on desktop and 36% of vh on portrait', () => {
  const desktop = calcClipRect(1440, 960);
  assert.ok(Math.abs(desktop.height - 960) < 1e-6);
  assert.ok(Math.abs(desktop.edgePx - 0.448 * 960) < 1e-6);
  assert.ok(desktop.left < 0 && desktop.left + desktop.width > 1440);

  const phone = calcClipRect(390, 844);
  assert.ok(Math.abs(phone.width - 1.55 * 390) < 1e-6);
  assert.ok(Math.abs(phone.left + 0.4 * phone.width - 0.5 * 390) < 1e-6);
  assert.ok(Math.abs(phone.edgePx - 0.36 * 844) < 1e-6);
  assert.ok(phone.splitPx > phone.top && phone.splitPx < phone.top + phone.height);
});

test('scroll mapping transitions cleanly from handling phase A to strip phase B', () => {
  const vw = 1440;
  const vh = 960;
  const stripWidth = 2400;
  const lettersWidth = 1800;
  const duration = 4.04;
  const metrics = calcTrackMetrics(vw, vh, stripWidth);

  const start = calcScrollState(0, vw, vh, stripWidth, lettersWidth, duration);
  assert.equal(start.q, 0);
  assert.equal(start.r, 0);
  assert.equal(start.settled, 0);
  assert.equal(start.stripX, vw);
  assert.equal(start.lettersX, vw);

  const settleStart = calcScrollState(
    metrics.phaseAScroll * 0.94,
    vw,
    vh,
    stripWidth,
    lettersWidth,
    duration,
  );
  assert.equal(settleStart.settled, 1);
  assert.equal(settleStart.r, 0);

  const end = calcScrollState(
    metrics.maxScroll,
    vw,
    vh,
    stripWidth,
    lettersWidth,
    duration,
  );
  assert.equal(end.q, 1);
  assert.ok(Math.abs(end.r - 1) < 1e-12);
  assert.ok(Math.abs(end.targetTime - (duration - 1 / 48)) < 1e-6);
  assert.ok(Math.abs(end.stripX - (vw - (stripWidth + 0.45 * vw))) < 1e-6);
  assert.ok(Math.abs(end.lettersX - -lettersWidth) < 1e-6);
});

test('card reveal gradient sweeps from -40% offscreen right to 160% past center', () => {
  assert.ok(Math.abs(calcCardRevealS(1.1 * 1440, 1440) - -40) < 1e-6);
  assert.ok(Math.abs(calcCardRevealS(0.98 * 1440, 1440) - 0) < 1e-6);
  assert.ok(Math.abs(calcCardRevealS(0.68 * 1440, 1440) - 100) < 1e-6);
  assert.equal(calcCardRevealS(0.4 * 1440, 1440), 160);
});

test('speed readout divides |dy|/dt by 32 and caps at 99', () => {
  assert.equal(calcSpeedKmh(0, 0.016), 0);
  assert.equal(calcSpeedKmh(640, 1), 20);
  assert.equal(calcSpeedKmh(5000, 1), 99);
});

test('recorder curve holds 0..4%, eases smoothly to 100% by 96%, and holds', () => {
  assert.deepEqual(calcRecorderSample(0), {progress: 0, dProgressDt: 0});
  assert.deepEqual(calcRecorderSample(0.44), {progress: 0, dProgressDt: 0});
  const mid = calcRecorderSample(5.5);
  assert.ok(mid.progress > 0.4 && mid.progress < 0.6);
  assert.ok(mid.dProgressDt > 0.1);
  assert.deepEqual(calcRecorderSample(10.56), {progress: 1, dProgressDt: 0});
  assert.deepEqual(calcRecorderSample(11), {progress: 1, dProgressDt: 0});
});

test('lerp and hero scroll progress clamp and interpolate cleanly', () => {
  assert.equal(lerp(0, 10, 0.5), 5);
  assert.equal(lerp(0, 10, 2), 10);
  assert.equal(calcHeroScrollProgress(-50, 500), 0);
  assert.equal(calcHeroScrollProgress(250, 500), 0.5);
  assert.equal(calcHeroScrollProgress(900, 500), 1);
  assert.equal(calcHeroScrollProgress(100, 0), 0);
});

test('parallax motion separates pointer depth planes and disables pointer shift when reducedMotion is active', () => {
  const rest = calcParallaxMotion(0, 0, 0, 1440, false);
  assert.equal(rest.lettersX, 0);
  assert.equal(rest.storeX, 0);
  assert.equal(rest.storeScale, 1);
  assert.equal(rest.editorialOpacity, 1);

  const hovered = calcParallaxMotion(1, -0.5, 0, 1440, false);
  assert.equal(hovered.lettersX, -24);
  assert.equal(hovered.lettersY, 6);
  assert.equal(hovered.storeX, 10);
  assert.equal(hovered.storeY, -3.5);
  assert.equal(hovered.editorialX, 5);

  const scrolled = calcParallaxMotion(1, 1, 1, 1440, true);
  assert.equal(scrolled.storeX, 0);
  assert.equal(scrolled.storeScale, 0.975);
  assert.ok(scrolled.lettersX > 180);
  assert.equal(scrolled.editorialOpacity, 0.55);
});

test('dark topbar activates once showcase band reaches navbar threshold', () => {
  assert.equal(isDarkTopbarActive(120, 56), false);
  assert.equal(isDarkTopbarActive(56, 56), true);
  assert.equal(isDarkTopbarActive(-240, 56), true);
});

test('Indonesian registration validation checks name length and email syntax', () => {
  const invalidEmpty = validateRegistrationInput(' ', 'bukan-email');
  assert.equal(invalidEmpty.valid, false);
  assert.ok(invalidEmpty.nameError.includes('nama lengkap'));
  assert.ok(invalidEmpty.emailError.includes('email yang valid'));

  const valid = validateRegistrationInput('Raka Pratama', 'raka@btrdys.id');
  assert.equal(valid.valid, true);
  assert.equal(valid.nameError, '');
  assert.equal(valid.emailError, '');
});

test('ScrollFloat stagger delays honor start, end, and center orders', () => {
  const startDelays = getScrollFloatDelays(4, 'start', 0.12);
  assert.equal(startDelays[0], 0);
  assert.ok(Math.abs(startDelays[3] - 0.36) < 1e-6);

  const endDelays = getScrollFloatDelays(4, 'end', 0.12);
  assert.ok(Math.abs(endDelays[0] - 0.36) < 1e-6);
  assert.equal(endDelays[3], 0);

  const centerDelays = getScrollFloatDelays(3, 'center', 0.12);
  assert.equal(centerDelays[1], 0);
  assert.ok(Math.abs(centerDelays[0] - 0.12) < 1e-6);
  assert.ok(Math.abs(centerDelays[2] - 0.12) < 1e-6);
});

