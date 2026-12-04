import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import { buildApp } from '../src/app.js';

async function setup() {
  const db = openDb(':memory:');
  seedIfEmpty(db);
  const app = await buildApp({ db, adminToken: 'secret-admin' });
  return { db, app };
}
const get = (app, url) => app.inject({ method: 'GET', url });

test('searching "piston" finds pistons only, with store details', async () => {
  const { app } = await setup();
  const res = await get(app, '/api/v1/search?q=piston');
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(body.count > 0);
  assert.ok(body.results.some((r) => r.part.nameFr === 'Piston'));
  assert.ok(body.results[0].store.name && body.results[0].store.wilaya.nameFr);
});

test('Arabic, French and dialect spellings all find the same part', async () => {
  const { app } = await setup();
  for (const q of ['مكبس', 'بيستون', 'Piston']) {
    const body = (await get(app, `/api/v1/search?q=${encodeURIComponent(q)}`)).json();
    assert.ok(body.results.some((r) => r.part.nameFr === 'Piston'), `no piston for "${q}"`);
  }
  const brakes = (await get(app, `/api/v1/search?q=${encodeURIComponent('plaquettes')}`)).json();
  assert.ok(brakes.results.every((r) => r.part.category === 'brakes'));
});

test('prefix and accent-insensitive matching', async () => {
  const { app } = await setup();
  const body = (await get(app, '/api/v1/search?q=' + encodeURIComponent('amortiss'))).json();
  assert.ok(body.results.some((r) => r.part.nameFr === 'Amortisseur avant'));
  const body2 = (await get(app, '/api/v1/search?q=' + encodeURIComponent('bougie d allumage'))).json();
  assert.ok(body2.count > 0);
});

test('wilaya filter, in-stock filter and price sort', async () => {
  const { app } = await setup();
  const alger = (await get(app, '/api/v1/search?q=filtre&wilaya=16')).json();
  assert.ok(alger.count > 0);
  assert.ok(alger.results.every((r) => r.store.wilaya.code === 16));

  const stocked = (await get(app, '/api/v1/search?q=filtre&inStock=true')).json();
  assert.ok(stocked.results.every((r) => r.stock > 0));

  const sorted = (await get(app, '/api/v1/search?q=filtre&sort=price')).json();
  const prices = sorted.results.map((r) => r.priceDzd);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test('distance sort uses the visitor position', async () => {
  const { app } = await setup();
  // Standing in Oran (35.69, -0.64): the nearest offers should come from Oran
  const body = (await get(app, '/api/v1/search?q=filtre&sort=distance&lat=35.69&lng=-0.64')).json();
  assert.ok(body.results[0].distanceKm < 5);
  assert.equal(body.results[0].store.wilaya.code, 31);
  const d = body.results.map((r) => r.distanceKm);
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
});

test('validation rejects short queries and bad wilaya codes', async () => {
  const { app } = await setup();
  assert.equal((await get(app, '/api/v1/search?q=a')).statusCode, 400);
  assert.equal((await get(app, '/api/v1/search?q=piston&wilaya=99')).statusCode, 400);
  assert.equal((await get(app, '/api/v1/search')).statusCode, 400);
});

test('wilayas endpoint lists all 58', async () => {
  const { app } = await setup();
  const body = (await get(app, '/api/v1/wilayas')).json();
  assert.equal(body.wilayas.length, 58);
});

test('a store can be onboarded and then publish its own stock', async () => {
  const { app } = await setup();

  const denied = await app.inject({
    method: 'POST', url: '/api/v1/admin/stores',
    headers: { 'x-admin-token': 'wrong' },
    payload: { name: 'Test Store', wilayaCode: 15, city: 'Tizi Ouzou' },
  });
  assert.equal(denied.statusCode, 401);

  const created = await app.inject({
    method: 'POST', url: '/api/v1/admin/stores',
    headers: { 'x-admin-token': 'secret-admin' },
    payload: { name: 'Test Store', wilayaCode: 15, city: 'Tizi Ouzou', phone: '0550 00 00 99' },
  });
  assert.equal(created.statusCode, 201);
  const { storeId, apiKey } = created.json();
  assert.match(apiKey, /^pdz_/);

  const noKey = await app.inject({ method: 'PUT', url: '/api/v1/inventory', payload: { items: [] } });
  assert.equal(noKey.statusCode, 401);

  const badPart = await app.inject({
    method: 'PUT', url: '/api/v1/inventory', headers: { 'x-api-key': apiKey },
    payload: { items: [{ partId: 9999, priceDzd: 1000 }] },
  });
  assert.equal(badPart.statusCode, 400);
  assert.deepEqual(badPart.json().partIds, [9999]);

  const ok = await app.inject({
    method: 'PUT', url: '/api/v1/inventory', headers: { 'x-api-key': apiKey },
    payload: { items: [{ partId: 1, brand: 'Test', priceDzd: 1234, stock: 5 }] },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().upserted, 1);

  // Pushing again updates the same offer instead of duplicating it
  await app.inject({
    method: 'PUT', url: '/api/v1/inventory', headers: { 'x-api-key': apiKey },
    payload: { items: [{ partId: 1, brand: 'Test', priceDzd: 1500, stock: 2 }] },
  });
  const found = (await get(app, '/api/v1/search?q=piston&wilaya=15')).json();
  const mine = found.results.filter((r) => r.store.id === storeId);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].priceDzd, 1500);

  const store = (await get(app, `/api/v1/stores/${storeId}`)).json();
  assert.equal(store.offersCount, 1);
  assert.equal((await get(app, '/api/v1/stores/99999')).statusCode, 404);
});

test('admin route is disabled when no admin token is configured', async () => {
  const db = openDb(':memory:');
  const app = await buildApp({ db, adminToken: '' });
  const res = await app.inject({
    method: 'POST', url: '/api/v1/admin/stores',
    headers: { 'x-admin-token': '' },
    payload: { name: 'X Store', wilayaCode: 16, city: 'Alger' },
  });
  assert.equal(res.statusCode, 401);
});
