export interface ClipRect {
  width: number;
  height: number;
  left: number;
  top: number;
  edgePx: number;
  splitPx: number;
}

export interface TrackMetrics {
  A: number;
  B: number;
  trackHeight: number;
  phaseAScroll: number;
  phaseBScroll: number;
  maxScroll: number;
}

export interface ScrollState {
  q: number;
  r: number;
  settled: 0 | 1;
  targetTime: number;
  stripX: number;
  lettersX: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isCompactViewport(vw: number, vh: number): boolean {
  return vw < 768 || vw <= vh;
}

export function calcUnit(vw: number, vh: number): number {
  if (isCompactViewport(vw, vh)) {
    return Math.min(vw / 430, 1.4);
  }
  return Math.min(vw / 1440, vh / 960);
}

export function calcClipRect(vw: number, vh: number): ClipRect {
  let width: number;
  let height: number;
  let left: number;
  let top: number;

  if (isCompactViewport(vw, vh)) {
    width = 1.55 * vw;
    height = width * (1080 / 1920);
    left = 0.5 * vw - 0.4 * width;
    top = 0.36 * vh - 0.448 * height;
  } else {
    const scale = Math.max(vw / 1920, vh / 1080);
    width = 1920 * scale;
    height = 1080 * scale;
    left = (vw - width) / 2;
    top = (vh - height) / 2;
  }

  return {
    width,
    height,
    left,
    top,
    edgePx: top + 0.448 * height,
    splitPx: top + 0.88 * height,
  };
}

export function calcTrackMetrics(
  vw: number,
  vh: number,
  stripWidth: number,
): TrackMetrics {
  const A = 2.4;
  const B = ((stripWidth + 0.45 * vw) / vw) * 1.1;
  return {
    A,
    B,
    trackHeight: (1 + A + B) * vh,
    phaseAScroll: A * vh,
    phaseBScroll: B * vh,
    maxScroll: (A + B) * vh,
  };
}

export function calcScrollState(
  scrollY: number,
  vw: number,
  vh: number,
  stripWidth: number,
  lettersWidth: number,
  duration: number,
): ScrollState {
  const {A, B} = calcTrackMetrics(vw, vh, stripWidth);
  const phaseAScroll = A * vh;
  const phaseBScroll = B * vh;
  const q = phaseAScroll > 0 ? clamp(scrollY / phaseAScroll, 0, 1) : 0;
  const r =
    phaseBScroll > 0
      ? clamp((scrollY - phaseAScroll) / phaseBScroll, 0, 1)
      : 0;
  const settled: 0 | 1 = q >= 0.94 ? 1 : 0;
  const targetTime = q * Math.max(0, duration - 1 / 48);
  const stripX = vw - r * (stripWidth + 0.45 * vw);
  const lettersX = vw - r * (lettersWidth + vw);

  return {q, r, settled, targetTime, stripX, lettersX};
}

export function calcCardRevealS(cardLeft: number, vw: number): number {
  return clamp((0.98 - cardLeft / vw) / 0.3, -0.4, 1.6) * 100;
}

export function calcSpeedKmh(deltaY: number, deltaTSec: number): number {
  if (deltaTSec <= 0) {
    return 0;
  }
  return Math.min(99, Math.abs(deltaY) / deltaTSec / 32);
}

function sampleBezierX(t: number, p1x: number, p2x: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t;
}

function sampleBezierY(t: number, p1y: number, p2y: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t;
}

function sampleBezierDerivativeX(t: number, p1x: number, p2x: number): number {
  const u = 1 - t;
  return (
    3 * u * u * p1x + 6 * u * t * (p2x - p1x) + 3 * t * t * (1 - p2x)
  );
}

function sampleBezierDerivativeY(t: number, p1y: number, p2y: number): number {
  const u = 1 - t;
  return (
    3 * u * u * p1y + 6 * u * t * (p2y - p1y) + 3 * t * t * (1 - p2y)
  );
}

export function evaluateCubicBezier(
  x: number,
  p1x = 0.4,
  p1y = 0.05,
  p2x = 0.55,
  p2y = 0.95,
): {y: number; dydx: number} {
  if (x <= 0) return {y: 0, dydx: 0};
  if (x >= 1) return {y: 1, dydx: 0};

  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = sampleBezierX(t, p1x, p2x) - x;
    if (Math.abs(err) < 1e-6) break;
    const dx = sampleBezierDerivativeX(t, p1x, p2x);
    if (Math.abs(dx) < 1e-6) break;
    t = clamp(t - err / dx, lo, hi);
  }
  for (let i = 0; i < 16; i++) {
    const curX = sampleBezierX(t, p1x, p2x);
    if (Math.abs(curX - x) < 1e-6) break;
    if (curX < x) lo = t;
    else hi = t;
    t = 0.5 * (lo + hi);
  }
  const dx = sampleBezierDerivativeX(t, p1x, p2x);
  const dy = sampleBezierDerivativeY(t, p1y, p2y);
  return {
    y: sampleBezierY(t, p1y, p2y),
    dydx: dx > 1e-6 ? dy / dx : 0,
  };
}

export function calcRecorderSample(
  tSec: number,
  totalDur = 11,
): {progress: number; dProgressDt: number} {
  const u = clamp(tSec / totalDur, 0, 1);
  if (u <= 0.04 || u >= 0.96) {
    return {progress: u >= 0.96 ? 1 : 0, dProgressDt: 0};
  }
  const s = (u - 0.04) / 0.92;
  const {y, dydx} = evaluateCubicBezier(s, 0.4, 0.05, 0.55, 0.95);
  return {
    progress: y,
    dProgressDt: dydx / (0.92 * totalDur),
  };
}

export interface ParallaxMotionState {
  scrollQ: number;
  lettersX: number;
  lettersY: number;
  storeX: number;
  storeY: number;
  storeScale: number;
  editorialX: number;
  editorialY: number;
  editorialOpacity: number;
}

export function lerp(current: number, target: number, alpha: number): number {
  return current + (target - current) * clamp(alpha, 0, 1);
}

export function calcHeroScrollProgress(scrollY: number, trackScrollSpan: number): number {
  if (trackScrollSpan <= 0) return 0;
  return clamp(scrollY / trackScrollSpan, 0, 1);
}

export function calcParallaxMotion(
  nx: number,
  ny: number,
  scrollQ: number,
  vw: number,
  reducedMotion: boolean,
): ParallaxMotionState {
  const q = clamp(scrollQ, 0, 1);
  const px = reducedMotion ? 0 : clamp(nx, -1, 1);
  const py = reducedMotion ? 0 : clamp(ny, -1, 1);
  const compact = vw < 768;

  const baseLettersSlide = Math.min(vw * (compact ? 0.18 : 0.14), 240) * q;
  const lettersX = baseLettersSlide - px * (compact ? 0 : 24);
  const lettersY = -py * (compact ? 0 : 12);

  const storeX = px * (compact ? 0 : 10);
  const storeY = -22 * q + py * (compact ? 0 : 7);
  const storeScale = 1 - 0.025 * q;

  const editorialX = px * (compact ? 0 : 5);
  const editorialY = -36 * q + py * (compact ? 0 : 4);
  const editorialOpacity = clamp(1 - 0.45 * q, 0.42, 1);

  return {
    scrollQ: q || 0,
    lettersX: lettersX || 0,
    lettersY: lettersY || 0,
    storeX: storeX || 0,
    storeY: storeY || 0,
    storeScale,
    editorialX: editorialX || 0,
    editorialY: editorialY || 0,
    editorialOpacity,
  };
}

export function isDarkTopbarActive(bandTopPx: number, thresholdPx = 56): boolean {
  return bandTopPx <= thresholdPx;
}

export interface RegistrationValidationResult {
  valid: boolean;
  nameError: string;
  emailError: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateRegistrationInput(
  name: string,
  email: string,
): RegistrationValidationResult {
  const cleanName = name.trim();
  const cleanEmail = email.trim();

  const nameError =
    cleanName.length < 2
      ? 'Masukkan nama lengkap minimal 2 karakter.'
      : '';
  const emailError = !EMAIL_RE.test(cleanEmail)
    ? 'Masukkan alamat email yang valid (contoh: nama@domain.com).'
    : '';

  return {
    valid: nameError === '' && emailError === '',
    nameError,
    emailError,
  };
}

