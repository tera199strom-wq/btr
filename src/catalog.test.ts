import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCatalogProducts,
  categorizeProduct,
  filterCatalogProducts,
  resolveProductImageUrl,
  type RawCatalogFile,
} from './catalog';

import {LOCAL_PRODUCT_IMAGES} from './product-images';

const rawJson = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'public/assets/aistudio/products_8bada299.json'),
    'utf8',
  ),
) as RawCatalogFile;

test('catalog loads all 96 products including Jaket Varsity and Rugby Shirt items', () => {
  const catalog = buildCatalogProducts(rawJson.products);
  assert.equal(catalog.length, 96);

  for (const product of catalog) {
    assert.ok(product.categories.length >= 1, `${product.id} must have a category`);
    assert.ok(product.name.length > 0);
    assert.ok(product.price.startsWith('Rp '));
  }

  assert.equal(filterCatalogProducts(catalog, 'jaket-varsity').length, 5);
  assert.equal(filterCatalogProducts(catalog, 'rugby-shirt').length, 6);
  assert.equal(filterCatalogProducts(catalog, 'kaos-oversize').length, 15);
  assert.equal(filterCatalogProducts(catalog, 'kaos').length, 32);
  assert.equal(filterCatalogProducts(catalog, 'celana').length, 16);
  assert.equal(filterCatalogProducts(catalog, 'hoodie').length, 6);
  assert.equal(filterCatalogProducts(catalog, 'hoodie-lengan-pendek').length, 4);
  assert.equal(filterCatalogProducts(catalog, 'tote-bag').length, 5);
  assert.equal(filterCatalogProducts(catalog, 'kemeja').length, 3);
  assert.equal(filterCatalogProducts(catalog, 'topi').length, 2);
  assert.equal(filterCatalogProducts(catalog, 'random-good-sale').length, 2);
  assert.equal(filterCatalogProducts(catalog, 'crewneck').length, 1);
  assert.equal(filterCatalogProducts(catalog, 'sling-bag').length, 1);

  const varsityWithLocalPhoto = filterCatalogProducts(catalog, 'jaket-varsity').filter(
    (item) => item.imageUrl && item.imageUrl.startsWith('/assets/aistudio/'),
  );
  assert.equal(varsityWithLocalPhoto.length, 5);
});

test('local product image map references real non-SVG .webp files on disk', () => {
  const catalog = buildCatalogProducts(rawJson.products);
  const localIds = Object.keys(LOCAL_PRODUCT_IMAGES);
  assert.equal(localIds.length, 35);

  for (const [id, relUrl] of Object.entries(LOCAL_PRODUCT_IMAGES)) {
    const diskPath = path.resolve(process.cwd(), 'public', relUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing image on disk for ${id}: ${diskPath}`);
    const head = fs.readFileSync(diskPath).subarray(0, 12).toString('utf8');
    assert.ok(!head.startsWith('<svg'), `SVG placeholder leaked into ${id}: ${relUrl}`);
  }

  for (let i = 31; i <= 90; i++) {
    const id = `betterdays-tkp-${String(i).padStart(3, '0')}`;
    const item = catalog.find((p) => p.id === id);
    assert.ok(item);
    assert.equal(item.imageUrl, null, `${id} should not display a Tokopedia SVG placeholder`);
  }
});

test('resolveProductImageUrl keeps valid/unexpired photos and drops zeus SVG or expired x-expires URLs', () => {
  const fixedNow = 1797390000 * 1000;
  assert.equal(
    resolveProductImageUrl('/assets/aistudio/sample.webp', fixedNow),
    '/assets/aistudio/sample.webp',
  );
  assert.equal(
    resolveProductImageUrl('https://lf-web-assets.tokopedia-static.net/obj/tokopedia-web-sg/zeus_v2/85cc883d.svg', fixedNow),
    null,
  );
  assert.equal(
    resolveProductImageUrl('https://p16-images-sign-sg.tokopedia-static.net/sample.webp?x-expires=1797351299', fixedNow),
    null,
  );
  assert.equal(
    resolveProductImageUrl('https://p16-images-sign-sg.tokopedia-static.net/sample.webp?x-expires=1797391180', fixedNow),
    'https://p16-images-sign-sg.tokopedia-static.net/sample.webp?x-expires=1797391180',
  );
  assert.equal(
    resolveProductImageUrl('https://p16-images-sign-sg.tokopedia-static.net/sample.webp', fixedNow),
    'https://p16-images-sign-sg.tokopedia-static.net/sample.webp',
  );
  assert.deepEqual(
    categorizeProduct('Betterdays Jaket Varsity Red Maroon - REDBULLS VST MR', 'Jaket Varsity').categories,
    ['jaket-varsity'],
  );
});
