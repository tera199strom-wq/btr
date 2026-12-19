import {LOCAL_PRODUCT_IMAGES} from './product-images';

export type CategorySlug =
  | 'hoodie'
  | 'crewneck'
  | 'kaos'
  | 'kemeja'
  | 'celana'
  | 'jaket-varsity'
  | 'kaos-oversize'
  | 'tote-bag'
  | 'sling-bag'
  | 'dompet'
  | 'hoodie-lengan-pendek'
  | 'random-good-sale'
  | 'topi'
  | 'rugby-shirt';

export interface RawProductItem {
  id: string;
  name: string;
  price: string;
  tokopedia_url: string;
  image_source_url?: string;
  image_file: string;
  category?: string;
}

export interface RawCatalogFile {
  brand: string;
  product_count: number;
  products: RawProductItem[];
}

export interface CatalogProduct extends RawProductItem {
  code: string;
  imageUrl: string | null;
  categories: CategorySlug[];
  categoryLabel: string;
}

export interface CategoryClassification {
  categories: CategorySlug[];
  label: string;
}

export const CATEGORY_LABELS: Record<CategorySlug, string> = {
  hoodie: 'Hoodie',
  crewneck: 'Crewneck',
  kaos: 'KAOS',
  kemeja: 'KEMEJA',
  celana: 'CELANA',
  'jaket-varsity': 'Jaket Varsity',
  'kaos-oversize': 'Kaos Oversize',
  'tote-bag': 'Tote Bag',
  'sling-bag': 'Sling Bag',
  dompet: 'Dompet',
  'hoodie-lengan-pendek': 'Hoodie Lengan Pendek',
  'random-good-sale': 'Random Good Sale',
  topi: 'Topi',
  'rugby-shirt': 'Rugby Shirt',
};

const EXPLICIT_CATEGORY_MAP: Record<string, CategorySlug> = {
  hoodie: 'hoodie',
  crewneck: 'crewneck',
  kaos: 'kaos',
  kemeja: 'kemeja',
  celana: 'celana',
  'jaket varsity': 'jaket-varsity',
  'kaos oversize': 'kaos-oversize',
  'tote bag': 'tote-bag',
  'sling bag': 'sling-bag',
  dompet: 'dompet',
  'hoodie lengan pendek': 'hoodie-lengan-pendek',
  'random good sale': 'random-good-sale',
  topi: 'topi',
  'rugby shirt': 'rugby-shirt',
};

export function resolveProductImageUrl(
  url?: string,
  nowMs: number = Date.now(),
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return null;
  }
  if (trimmed.includes('zeus_v2/85cc883d.svg')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const expiresSec = Number(parsed.searchParams.get('x-expires'));
    if (Number.isFinite(expiresSec) && expiresSec > 0 && expiresSec * 1000 <= nowMs) {
      return null;
    }
  } catch {
    return null;
  }
  return trimmed;
}

export function categorizeProduct(
  name: string,
  explicitCategory?: string,
): CategoryClassification {
  const lower = name.toLowerCase();

  if (lower.includes('hoodie') && lower.includes('lengan pendek')) {
    return {
      categories: ['hoodie-lengan-pendek'],
      label: CATEGORY_LABELS['hoodie-lengan-pendek'],
    };
  }

  if (lower.includes('random good')) {
    const categories: CategorySlug[] = ['random-good-sale'];
    if (lower.includes('crewneck')) {
      categories.push('crewneck');
      return {categories, label: 'Random Good Sale · Crewneck'};
    }
    if (lower.includes('hoodie')) {
      categories.push('hoodie');
      return {categories, label: 'Random Good Sale · Hoodie'};
    }
    return {categories, label: CATEGORY_LABELS['random-good-sale']};
  }

  if (lower.includes('rugby')) {
    return {categories: ['rugby-shirt'], label: CATEGORY_LABELS['rugby-shirt']};
  }

  if (lower.includes('tote bag')) {
    return {categories: ['tote-bag'], label: CATEGORY_LABELS['tote-bag']};
  }

  if (lower.includes('sling bag')) {
    return {categories: ['sling-bag'], label: CATEGORY_LABELS['sling-bag']};
  }

  if (lower.includes('dompet') || lower.includes('wallet')) {
    return {categories: ['dompet'], label: CATEGORY_LABELS.dompet};
  }

  if (lower.includes('topi') || lower.includes('polocaps')) {
    return {categories: ['topi'], label: CATEGORY_LABELS.topi};
  }

  if (lower.includes('kemeja') || lower.includes('shirt jaket')) {
    return {categories: ['kemeja'], label: CATEGORY_LABELS.kemeja};
  }

  if (
    lower.includes('celana') ||
    lower.includes('celna') ||
    lower.includes('celan ') ||
    lower.includes('pants') ||
    lower.includes('board short')
  ) {
    return {categories: ['celana'], label: CATEGORY_LABELS.celana};
  }

  if (lower.includes('varsity')) {
    return {categories: ['jaket-varsity'], label: CATEGORY_LABELS['jaket-varsity']};
  }

  if (lower.includes('hoodie') || lower.includes('cagoule')) {
    return {categories: ['hoodie'], label: CATEGORY_LABELS.hoodie};
  }

  if (lower.includes('crewneck')) {
    return {categories: ['crewneck'], label: CATEGORY_LABELS.crewneck};
  }

  if (lower.includes('oversize')) {
    return {categories: ['kaos-oversize'], label: CATEGORY_LABELS['kaos-oversize']};
  }

  if (lower.includes('kaos') || lower.includes('t-shirt') || lower.includes('t-shirrt')) {
    return {categories: ['kaos'], label: CATEGORY_LABELS.kaos};
  }

  if (explicitCategory) {
    const mapped = EXPLICIT_CATEGORY_MAP[explicitCategory.trim().toLowerCase()];
    if (mapped) {
      return {categories: [mapped], label: CATEGORY_LABELS[mapped]};
    }
  }

  return {categories: ['kaos'], label: CATEGORY_LABELS.kaos};
}

export function buildCatalogProducts(items: RawProductItem[]): CatalogProduct[] {
  return items.map((item, index) => {
    const classified = categorizeProduct(item.name, item.category);
    const numMatch = item.id.match(/(\d+)$/);
    const code = numMatch ? numMatch[1].padStart(3, '0') : String(index + 1).padStart(3, '0');
    const localImage = LOCAL_PRODUCT_IMAGES[item.id];
    return {
      ...item,
      code,
      imageUrl: localImage ?? resolveProductImageUrl(item.image_source_url),
      categories: classified.categories,
      categoryLabel: classified.label,
    };
  });
}

export function filterCatalogProducts(
  products: CatalogProduct[],
  activeCategory: string,
): CatalogProduct[] {
  if (!activeCategory) {
    return products;
  }
  return products.filter((product) =>
    product.categories.includes(activeCategory as CategorySlug),
  );
}
