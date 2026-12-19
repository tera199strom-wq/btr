import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {isDarkTopbarActive} from './scroll-math';
import {mountScrollFloat} from './scroll-float';
import {mountScrollVelocity} from './scroll-velocity';
import {
  buildCatalogProducts,
  filterCatalogProducts,
  type CatalogProduct,
  type RawCatalogFile,
} from './catalog';

gsap.registerPlugin(ScrollTrigger);

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const INITIAL_VISIBLE_LIMIT = 16;

const bandSection = document.getElementById('produk');
const topBar = document.querySelector<HTMLElement>('.top-nav');
const menuTrigger = document.getElementById('menu-trigger') as HTMLButtonElement | null;
const navLogoLink = document.querySelector<HTMLAnchorElement>('.nav-logo');
const produkTitle = document.getElementById('produk-title');

const drawer = document.getElementById('nav-drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerClose = document.getElementById('drawer-close') as HTMLButtonElement | null;

const filterButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-filter]'),
);
const mobileCategorySelect = document.getElementById(
  'mobile-category-select',
) as HTMLSelectElement | null;
const dropGrid = document.getElementById('drop-grid');
const dropEmpty = document.getElementById('drop-empty');
const dropEmptyTitle = document.getElementById('drop-empty-title');
const dropEmptyReset = document.getElementById('drop-empty-reset') as HTMLButtonElement | null;
const dropMoreWrap = document.getElementById('drop-more-wrap');
const dropMoreBtn = document.getElementById('drop-more-btn') as HTMLButtonElement | null;
const floatingMsgBtn = document.getElementById(
  'floating-msg-btn',
) as HTMLAnchorElement | null;
const jumpLinks = Array.from(
  document.querySelectorAll<HTMLAnchorElement>('[data-jump]'),
);

let catalogProducts: CatalogProduct[] = [];
const cardElements = new Map<string, HTMLElement>();
const selectedProductIds = new Set<string>();
let activeCategory = '';
let activeCategoryLabel = '';
let showAllUnfiltered = false;
let lastTriggerEl: HTMLElement | null = null;
let closeTimer: number | null = null;

function syncTopbarContrast() {
  if (!bandSection || !topBar) return;
  const dark = isDarkTopbarActive(bandSection.getBoundingClientRect().top, 56);
  topBar.classList.toggle('is-over-dark', dark);
}

window.addEventListener('scroll', syncTopbarContrast, {passive: true});
window.addEventListener('resize', syncTopbarContrast, {passive: true});

function scrollToTarget(selector: string) {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;
  if (selector === '#top') {
    window.scrollTo({
      top: 0,
      behavior: reducedMotionQuery.matches ? 'auto' : 'smooth',
    });
    return;
  }
  target.scrollIntoView({
    behavior: reducedMotionQuery.matches ? 'auto' : 'smooth',
    block: 'start',
  });
}

if (navLogoLink) {
  navLogoLink.addEventListener('click', (event) => {
    event.preventDefault();
    scrollToTarget('#top');
  });
}

function createProductCard(product: CatalogProduct, index: number): HTMLElement {
  const article = document.createElement('article');
  article.className = 'drop-card';
  article.dataset.category = product.categories.join(' ');
  article.dataset.productId = product.id;
  article.dataset.imageFile = product.image_file;

  const media = document.createElement('div');
  media.className = 'drop-media';

  const makePlaceholder = () => {
    const placeholder = document.createElement('div');
    placeholder.className = 'drop-media-placeholder';

    const sku = document.createElement('span');
    sku.className = 'drop-media-sku';
    sku.textContent = `BTR-${product.code}`;

    const hint = document.createElement('span');
    hint.className = 'drop-media-hint';
    hint.textContent = 'Foto Segera Hadir';

    placeholder.append(sku, hint);
    return placeholder;
  };

  if (product.imageUrl) {
    media.classList.add('drop-media--has-img');
    const img = document.createElement('img');
    img.src = product.imageUrl;
    img.alt = product.name;
    img.loading = index < INITIAL_VISIBLE_LIMIT ? 'eager' : 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      media.classList.remove('drop-media--has-img');
      img.remove();
      media.append(makePlaceholder());
    });
    media.append(img);
  } else {
    media.append(makePlaceholder());
  }

  const body = document.createElement('div');
  body.className = 'drop-body';

  const meta = document.createElement('div');
  meta.className = 'drop-meta';
  meta.textContent = product.categoryLabel;

  const name = document.createElement('h3');
  name.className = 'drop-name';
  name.textContent = product.name;

  const foot = document.createElement('div');
  foot.className = 'drop-foot';

  const price = document.createElement('span');
  price.className = 'drop-price';
  price.textContent = product.price;

  const interestBtn = document.createElement('button');
  interestBtn.type = 'button';
  interestBtn.className = 'btn-outline-light';
  interestBtn.dataset.selectDrop = product.name;
  interestBtn.setAttribute('aria-pressed', 'false');
  interestBtn.textContent = 'Daftar Minat';

  interestBtn.addEventListener('click', () => {
    const isNowSelected = !selectedProductIds.has(product.id);
    if (isNowSelected) {
      selectedProductIds.add(product.id);
    } else {
      selectedProductIds.delete(product.id);
    }
    interestBtn.classList.toggle('is-selected', isNowSelected);
    interestBtn.setAttribute('aria-pressed', isNowSelected ? 'true' : 'false');
    interestBtn.textContent = isNowSelected ? 'Minat Tercatat ✓' : 'Daftar Minat';
  });

  foot.append(price, interestBtn);
  body.append(meta, name, foot);
  article.append(media, body);
  return article;
}

function renderCatalogCards(products: CatalogProduct[]) {
  if (!dropGrid) return;
  for (const el of cardElements.values()) {
    el.remove();
  }
  cardElements.clear();

  const fragment = document.createDocumentFragment();
  products.forEach((product, index) => {
    const card = createProductCard(product, index);
    cardElements.set(product.id, card);
    fragment.append(card);
  });

  if (dropEmpty) {
    dropGrid.insertBefore(fragment, dropEmpty);
  } else {
    dropGrid.append(fragment);
  }
}

function applyFilter(category: string, label = '') {
  activeCategory = category;
  activeCategoryLabel = label;

  const matching = filterCatalogProducts(catalogProducts, activeCategory);
  const matchingIds = new Set(matching.map((item) => item.id));
  const limit =
    !activeCategory && !showAllUnfiltered ? INITIAL_VISIBLE_LIMIT : Number.POSITIVE_INFINITY;

  let shownCount = 0;
  for (const product of catalogProducts) {
    const card = cardElements.get(product.id);
    if (!card) continue;
    const isMatch = matchingIds.has(product.id);
    const shouldShow = isMatch && shownCount < limit;
    card.hidden = !shouldShow;
    if (shouldShow) {
      shownCount += 1;
    }
  }

  for (const btn of filterButtons) {
    const active = Boolean(activeCategory) && btn.dataset.filter === activeCategory;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  if (mobileCategorySelect) {
    mobileCategorySelect.value = activeCategory;
  }

  if (dropEmpty) {
    dropEmpty.hidden = matching.length > 0;
  }
  if (dropEmptyTitle && activeCategoryLabel) {
    dropEmptyTitle.textContent = `Produk ${activeCategoryLabel} segera hadir.`;
  }

  if (dropMoreWrap && dropMoreBtn) {
    const hasMore =
      !activeCategory && !showAllUnfiltered && matching.length > INITIAL_VISIBLE_LIMIT;
    dropMoreWrap.hidden = !hasMore;
    if (hasMore) {
      dropMoreBtn.textContent = `Tampilkan Semua (${matching.length} Produk)`;
    }
  }

  ScrollTrigger.refresh();
}

for (const btn of filterButtons) {
  btn.addEventListener('click', () => {
    const nextFilter = btn.dataset.filter || '';
    if (activeCategory === nextFilter) {
      applyFilter('');
    } else {
      applyFilter(nextFilter, btn.textContent?.trim() || '');
    }
  });
}

if (mobileCategorySelect) {
  mobileCategorySelect.addEventListener('change', () => {
    const nextFilter = mobileCategorySelect.value;
    const selectedOption = mobileCategorySelect.selectedOptions[0];
    const label = nextFilter ? selectedOption?.textContent?.trim() || '' : '';
    applyFilter(nextFilter, label);
  });
}

const footerFilterButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-footer-filter]'),
);
for (const btn of footerFilterButtons) {
  btn.addEventListener('click', () => {
    const nextFilter = btn.dataset.footerFilter || '';
    const matchingTab = filterButtons.find((tab) => tab.dataset.filter === nextFilter);
    const label = matchingTab?.textContent?.trim() || btn.textContent?.trim() || '';
    applyFilter(nextFilter, label);
    scrollToTarget('#produk');
  });
}

if (dropEmptyReset) {
  dropEmptyReset.addEventListener('click', () => {
    applyFilter('');
  });
}

if (dropMoreBtn) {
  dropMoreBtn.addEventListener('click', () => {
    showAllUnfiltered = true;
    applyFilter(activeCategory, activeCategoryLabel);
  });
}

async function loadCatalog() {
  try {
    const response = await fetch('/assets/aistudio/products_8bada299.json');
    if (!response.ok) {
      throw new Error(`Catalog fetch failed: ${response.status}`);
    }
    const data = (await response.json()) as RawCatalogFile;
    catalogProducts = buildCatalogProducts(data.products || []);
    renderCatalogCards(catalogProducts);
    applyFilter(activeCategory, activeCategoryLabel);
  } catch {
    if (dropEmpty && dropEmptyTitle) {
      dropEmptyTitle.textContent = 'Katalog produk belum dapat dimuat.';
      dropEmpty.hidden = false;
    }
  }
}

function openDrawer(triggerEl: HTMLElement | null) {
  if (!drawer) return;
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }
  lastTriggerEl = triggerEl;
  drawer.classList.remove('is-closing');
  drawer.hidden = false;
  drawer.setAttribute('data-open', 'true');
  document.body.style.overflow = 'hidden';
  if (menuTrigger) {
    menuTrigger.setAttribute('aria-expanded', 'true');
  }
  window.requestAnimationFrame(() => {
    drawerClose?.focus();
  });
}

function finalizeCloseDrawer() {
  if (!drawer) return;
  closeTimer = null;
  drawer.classList.remove('is-closing');
  drawer.hidden = true;
  document.body.style.overflow = '';
  if (menuTrigger) {
    menuTrigger.setAttribute('aria-expanded', 'false');
  }
  if (lastTriggerEl) {
    lastTriggerEl.focus();
    lastTriggerEl = null;
  }
}

function closeDrawer() {
  if (!drawer || drawer.hidden || drawer.classList.contains('is-closing')) return;
  drawer.removeAttribute('data-open');

  if (reducedMotionQuery.matches) {
    finalizeCloseDrawer();
    return;
  }

  drawer.classList.add('is-closing');
  closeTimer = window.setTimeout(finalizeCloseDrawer, 700);
}

if (menuTrigger) {
  menuTrigger.addEventListener('click', () => {
    if (drawer?.hidden || drawer?.classList.contains('is-closing')) {
      openDrawer(menuTrigger);
    } else {
      closeDrawer();
    }
  });
}

if (drawerClose) {
  drawerClose.addEventListener('click', closeDrawer);
}

if (drawerBackdrop) {
  drawerBackdrop.addEventListener('click', closeDrawer);
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && drawer && !drawer.hidden) {
    closeDrawer();
  }
});

for (const link of jumpLinks) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const target = link.getAttribute('href') || '#top';
    closeDrawer();
    scrollToTarget(target);
  });
}

syncTopbarContrast();
void loadCatalog();

mountScrollFloat(produkTitle, {
  effect: 'float',
  splitBy: 'chars',
  direction: 'up',
  order: 'start',
  fromColor: 'currentColor',
  animationDuration: 2.1,
  ease: 'back.inOut(2)',
  scrollStart: 'center bottom+=50%',
  scrollEnd: 'bottom bottom-=40%',
  stagger: 0.12,
  distance: 120,
  stretch: 2.3,
  smoothing: 0.7,
});

const brandScrollVelocity = document.getElementById('brand-scroll-velocity');
mountScrollVelocity(brandScrollVelocity, {
  texts: ['Btr™ Betterdays Store', 'Make Every Day Better'],
  velocity: 100,
  skewWithVelocity: 0,
  scaleWithVelocity: 0,
  draggable: true,
  fontSize: 104,
  fontWeight: 900,
  className: 'custom-scroll-text',
});

const platformBanner = document.querySelector<HTMLElement>('.platform-banner');
const platformBannerImg = document.getElementById('platform-banner-img');

if (platformBanner && platformBannerImg) {
  const bannerMm = gsap.matchMedia();
  bannerMm.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(
      platformBannerImg,
      {
        xPercent: 105,
        opacity: 0.01,
      },
      {
        xPercent: 0,
        opacity: 1,
        duration: 1.05,
        ease: 'power3.out',
        clearProps: 'willChange',
        scrollTrigger: {
          trigger: platformBanner,
          start: 'top 86%',
          once: true,
          invalidateOnRefresh: true,
        },
      },
    );
  });
}

function initWhyHorizontalGallery() {
  const whySection = document.getElementById('keunggulan');
  const wrapper = whySection?.querySelector<HTMLElement>('.why-horiz-wrapper');
  const pinWrap = whySection?.querySelector<HTMLElement>('.why-horiz-strip');
  if (!whySection || !wrapper || !pinWrap) return;

  const mm = gsap.matchMedia();
  mm.add('(min-width: 821px) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
    wrapper.scrollLeft = 0;

    let horizontalScrollLength = 0;

    const syncTrackHeight = () => {
      const pinWrapWidth = pinWrap.scrollWidth;
      horizontalScrollLength = Math.max(0, pinWrapWidth - window.innerWidth);
      whySection.style.setProperty('--why-scroll-distance', `${Math.max(pinWrapWidth, 600)}px`);
    };

    syncTrackHeight();

    const horizTween = gsap.to(pinWrap, {
      x: () => -horizontalScrollLength,
      ease: 'none',
      scrollTrigger: {
        trigger: whySection,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
      },
    });

    const cards = gsap.utils.toArray<HTMLElement>('.why-card', pinWrap);
    cards.forEach((card, index) => {
      if (index >= 2) {
        gsap.fromTo(
          card,
          {opacity: 0.72, y: 14},
          {
            opacity: 1,
            y: 0,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              containerAnimation: horizTween,
              start: 'left 94%',
              end: 'left 64%',
              scrub: true,
            },
          },
        );
      }
    });

    ScrollTrigger.addEventListener('refreshInit', syncTrackHeight);

    return () => {
      ScrollTrigger.removeEventListener('refreshInit', syncTrackHeight);
      whySection.style.removeProperty('--why-scroll-distance');
    };
  });
}

initWhyHorizontalGallery();

if (floatingMsgBtn) {
  let msgHideTimer: number | null = null;
  let isMsgHoveredOrFocused = false;
  const MSG_IDLE_HIDE_MS = 2800;

  const hideFloatingMsg = () => {
    if (isMsgHoveredOrFocused) return;
    floatingMsgBtn.classList.remove('is-visible');
  };

  const scheduleHideFloatingMsg = () => {
    if (msgHideTimer !== null) {
      window.clearTimeout(msgHideTimer);
    }
    msgHideTimer = window.setTimeout(hideFloatingMsg, MSG_IDLE_HIDE_MS);
  };

  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollY <= 60) {
        if (msgHideTimer !== null) {
          window.clearTimeout(msgHideTimer);
          msgHideTimer = null;
        }
        floatingMsgBtn.classList.remove('is-visible');
        return;
      }
      floatingMsgBtn.classList.add('is-visible');
      scheduleHideFloatingMsg();
    },
    {passive: true},
  );

  floatingMsgBtn.addEventListener('mouseenter', () => {
    isMsgHoveredOrFocused = true;
    if (msgHideTimer !== null) {
      window.clearTimeout(msgHideTimer);
      msgHideTimer = null;
    }
  });

  floatingMsgBtn.addEventListener('mouseleave', () => {
    isMsgHoveredOrFocused = false;
    if (floatingMsgBtn.classList.contains('is-visible')) {
      scheduleHideFloatingMsg();
    }
  });

  floatingMsgBtn.addEventListener('focusin', () => {
    isMsgHoveredOrFocused = true;
    if (msgHideTimer !== null) {
      window.clearTimeout(msgHideTimer);
      msgHideTimer = null;
    }
  });

  floatingMsgBtn.addEventListener('focusout', () => {
    isMsgHoveredOrFocused = false;
    if (floatingMsgBtn.classList.contains('is-visible')) {
      scheduleHideFloatingMsg();
    }
  });
}
