import {gsap} from 'gsap';

export interface ScrollVelocityOptions {
  texts: string[];
  velocity?: number;
  skewWithVelocity?: number;
  scaleWithVelocity?: number;
  draggable?: boolean;
  fontSize?: number;
  fontWeight?: number | string;
  className?: string;
  numCopies?: number;
}

interface RowState {
  scroller: HTMLElement;
  parallax: HTMLElement;
  firstCopy: HTMLElement;
  baseDirection: number;
  baseX: number;
  copyWidth: number;
  isDragging: boolean;
  dragPointerId: number | null;
  lastPointerX: number;
  dragVelocity: number;
  currentSkew: number;
  currentScale: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const wrap = (min: number, max: number, value: number): number => {
  const range = max - min;
  if (range <= 0) return min;
  return ((((value - min) % range) + range) % range) + min;
};

export function mountScrollVelocity(
  containerEl: HTMLElement | null,
  options: ScrollVelocityOptions,
): () => void {
  if (!containerEl) return () => {};

  const {
    texts,
    velocity = 100,
    skewWithVelocity = 0,
    scaleWithVelocity = 0,
    draggable = true,
    fontSize = 104,
    fontWeight = 900,
    className = 'custom-scroll-text',
    numCopies = 8,
  } = options;

  if (!texts.length) return () => {};

  containerEl.textContent = '';
  containerEl.classList.add('sv-root');
  if (draggable) {
    containerEl.classList.add('sv-root--draggable');
  }
  containerEl.style.setProperty('--sv-font-size', `${fontSize}px`);
  containerEl.style.setProperty('--sv-font-weight', String(fontWeight));

  const rows: RowState[] = [];
  const cleanupListeners: Array<() => void> = [];

  texts.forEach((rawText, rowIndex) => {
    const label = rawText.trim();
    if (!label) return;

    const parallax = document.createElement('div');
    parallax.className = 'sv-parallax';
    if (rowIndex % 2 === 1) {
      parallax.classList.add('sv-parallax--alt');
    }

    const scroller = document.createElement('div');
    scroller.className = 'sv-scroller';
    scroller.setAttribute('aria-hidden', 'true');

    const srOnly = document.createElement('span');
    srOnly.className = 'sv-sr-only';
    srOnly.textContent = label;
    parallax.appendChild(srOnly);

    let firstCopy: HTMLElement | null = null;
    for (let i = 0; i < numCopies; i += 1) {
      const span = document.createElement('span');
      span.className = ['sv-copy', className, rowIndex % 2 === 1 ? 'sv-copy--outline' : '']
        .filter(Boolean)
        .join(' ');
      span.style.fontWeight = String(fontWeight);

      const textNode = document.createTextNode(label);
      const sep = document.createElement('span');
      sep.className = 'sv-sep';
      sep.textContent = '•';

      span.append(textNode, sep);
      scroller.appendChild(span);
      if (i === 0) {
        firstCopy = span;
      }
    }

    if (!firstCopy) return;

    parallax.appendChild(scroller);
    containerEl.appendChild(parallax);

    const row: RowState = {
      scroller,
      parallax,
      firstCopy,
      baseDirection: rowIndex % 2 === 0 ? -1 : 1,
      baseX: rowIndex * -180,
      copyWidth: firstCopy.getBoundingClientRect().width || 400,
      isDragging: false,
      dragPointerId: null,
      lastPointerX: 0,
      dragVelocity: 0,
      currentSkew: 0,
      currentScale: 1,
    };

    if (draggable) {
      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        row.isDragging = true;
        row.dragPointerId = event.pointerId;
        row.lastPointerX = event.clientX;
        row.dragVelocity = 0;
        parallax.classList.add('is-dragging');
        try {
          parallax.setPointerCapture(event.pointerId);
        } catch {
          // Ignore pointer capture errors on synthetic events
        }
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!row.isDragging || row.dragPointerId !== event.pointerId) return;
        const dx = event.clientX - row.lastPointerX;
        row.lastPointerX = event.clientX;
        row.baseX += dx;
        row.dragVelocity = clamp(dx * 32, -1600, 1600);
      };

      const endDrag = (event: PointerEvent) => {
        if (!row.isDragging || row.dragPointerId !== event.pointerId) return;
        row.isDragging = false;
        row.dragPointerId = null;
        parallax.classList.remove('is-dragging');
        try {
          if (parallax.hasPointerCapture(event.pointerId)) {
            parallax.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore pointer release errors
        }
      };

      parallax.addEventListener('pointerdown', onPointerDown);
      parallax.addEventListener('pointermove', onPointerMove);
      parallax.addEventListener('pointerup', endDrag);
      parallax.addEventListener('pointercancel', endDrag);

      cleanupListeners.push(() => {
        parallax.removeEventListener('pointerdown', onPointerDown);
        parallax.removeEventListener('pointermove', onPointerMove);
        parallax.removeEventListener('pointerup', endDrag);
        parallax.removeEventListener('pointercancel', endDrag);
      });
    }

    rows.push(row);
  });

  if (!rows.length) return () => {};

  const measureWidths = () => {
    for (const row of rows) {
      const measured = row.firstCopy.getBoundingClientRect().width;
      if (measured > 0) {
        row.copyWidth = measured;
      }
    }
  };

  measureWidths();
  if (document.fonts && document.fonts.ready) {
    void document.fonts.ready.then(measureWidths);
  }
  window.addEventListener('resize', measureWidths, {passive: true});
  cleanupListeners.push(() => {
    window.removeEventListener('resize', measureWidths);
  });

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastScrollY = window.scrollY;
  let targetScrollBoost = 0;
  let smoothScrollBoost = 0;

  const onScroll = () => {
    const currentY = window.scrollY;
    const delta = Math.abs(currentY - lastScrollY);
    lastScrollY = currentY;
    targetScrollBoost = clamp(targetScrollBoost + delta * 1.4, 0, 320);
  };

  window.addEventListener('scroll', onScroll, {passive: true});
  cleanupListeners.push(() => {
    window.removeEventListener('scroll', onScroll);
  });

  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(Math.max(deltaMs, 1), 64) / 1000;
    const reduced = reducedMotionQuery.matches;

    // Gentle momentum glide: decays smoothly without sudden braking jerks
    targetScrollBoost *= Math.exp(-dt * 2.6);
    if (targetScrollBoost < 0.5) targetScrollBoost = 0;
    smoothScrollBoost += (targetScrollBoost - smoothScrollBoost) * (1 - Math.exp(-dt * 8));

    const forwardSpeed = velocity + smoothScrollBoost;

    for (const row of rows) {
      if (!row.isDragging) {
        if (!reduced) {
          row.baseX += row.baseDirection * forwardSpeed * dt + row.dragVelocity * dt;
        } else {
          row.baseX += row.dragVelocity * dt;
        }

        row.dragVelocity *= Math.exp(-dt * 4.5);
        if (Math.abs(row.dragVelocity) < 0.5) row.dragVelocity = 0;
      }

      const wrappedX = wrap(-row.copyWidth, 0, row.baseX);

      if (skewWithVelocity === 0 && scaleWithVelocity === 0) {
        row.scroller.style.transform = `translate3d(${wrappedX.toFixed(2)}px, 0, 0)`;
      } else {
        const combinedVel = row.dragVelocity - smoothScrollBoost;
        const skewNorm = clamp(combinedVel / 1400, -1, 1);
        const scaleNorm = clamp(Math.abs(combinedVel) / 1400, 0, 1);
        const targetSkew = reduced ? 0 : skewNorm * skewWithVelocity;
        const targetScale = reduced ? 1 : 1 + scaleNorm * scaleWithVelocity;
        const lerpFactor = 1 - Math.exp(-dt * 10);
        row.currentSkew += (targetSkew - row.currentSkew) * lerpFactor;
        row.currentScale += (targetScale - row.currentScale) * lerpFactor;
        row.scroller.style.transform =
          `translate3d(${wrappedX.toFixed(2)}px, 0, 0) ` +
          (skewWithVelocity !== 0 ? `skewX(${row.currentSkew.toFixed(2)}deg) ` : '') +
          (scaleWithVelocity !== 0 ? `scale(${row.currentScale.toFixed(4)})` : '');
      }
    }
  };

  gsap.ticker.add(tick);

  return () => {
    gsap.ticker.remove(tick);
    for (const fn of cleanupListeners) {
      fn();
    }
  };
}
