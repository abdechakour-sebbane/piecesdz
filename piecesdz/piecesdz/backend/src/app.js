import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { insertStore, upsertOffers } from './db.js';
import { searchOffers, storeView } from './search.js';
import { WILAYAS } from './wilayas.js';

const hashKey = (key) => createHash('sha256').update(key).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function buildApp({ db, adminToken = '', logger = false }) {
  const app = Fastify({ logger });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/api/v1/wilayas', async () => ({ wilayas: WILAYAS }));

  // The catalog of parts. Store integrations use these ids when pushing inventory.
  app.get('/api/v1/parts', async () => ({
    parts: db
      .prepare('SELECT id, category, name_fr AS nameFr, name_en AS nameEn, name_ar AS nameAr FROM parts ORDER BY id')
      .all(),
  }));

  app.get(
    '/api/v1/search',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['q'],
          properties: {
            q: { type: 'string', minLength: 2, maxLength: 80 },
            wilaya: { type: 'integer', minimum: 1, maximum: 58 },
            make: { type: 'string', maxLength: 40 },
            inStock: { type: 'boolean' },
            lat: { type: 'number', minimum: -90, maximum: 90 },
            lng: { type: 'number', minimum: -180, maximum: 180 },
            sort: { type: 'string', enum: ['relevance', 'price', 'distance'] },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
            offset: { type: 'integer', minimum: 0, default: 0 },
          },
        },
      },
    },
    async (req) => ({ query: req.query.q, ...searchOffers(db, req.query) }),
  );

  app.get(
    '/api/v1/stores/:id',
    { schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } } },
    async (req, reply) => {
      const row = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
      if (!row) return reply.code(404).send({ error: 'store_not_found' });
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM offers WHERE store_id = ?').get(row.id);
      return { ...storeView(row), offersCount: n };
    },
  );

  // ---- Admin: onboard a store and hand it an API key (shown once) ----
  app.post(
    '/api/v1/admin/stores',
    {
      preValidation: async (req, reply) => {
        const ok = adminToken && safeEqual(req.headers['x-admin-token'] ?? '', adminToken);
        if (!ok) return reply.code(401).send({ error: 'unauthorized' });
      },
      schema: {
        body: {
          type: 'object',
          required: ['name', 'wilayaCode', 'city'],
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 100 },
            wilayaCode: { type: 'integer', minimum: 1, maximum: 58 },
            city: { type: 'string', minLength: 2, maxLength: 80 },
            address: { type: 'string', maxLength: 200 },
            lat: { type: 'number', minimum: -90, maximum: 90 },
            lng: { type: 'number', minimum: -180, maximum: 180 },
            phone: { type: 'string', maxLength: 30 },
            hours: { type: 'string', maxLength: 100 },
          },
        },
      },
    },
    async (req, reply) => {
      const apiKey = `pdz_${randomBytes(24).toString('hex')}`;
      const id = insertStore(db, { ...req.body, verified: true, apiKeyHash: hashKey(apiKey) });
      return reply.code(201).send({ storeId: id, apiKey });
    },
  );

  // ---- Stores push their stock and prices here ----
  app.decorateRequest('store', null);
  app.put(
    '/api/v1/inventory',
    {
      preValidation: async (req, reply) => {
        const key = req.headers['x-api-key'];
        const store = key
          ? db.prepare('SELECT id FROM stores WHERE api_key_hash = ?').get(hashKey(String(key)))
          : null;
        if (!store) return reply.code(401).send({ error: 'invalid_api_key' });
        req.store = store;
      },
      schema: {
        body: {
          type: 'object',
          required: ['items'],
          properties: {
            items: {
              type: 'array',
              minItems: 1,
              maxItems: 500,
              items: {
                type: 'object',
                required: ['partId', 'priceDzd'],
                properties: {
                  partId: { type: 'integer', minimum: 1 },
                  brand: { type: 'string', maxLength: 60, default: '' },
                  condition: { type: 'string', enum: ['new', 'used', 'reconditioned'], default: 'new' },
                  priceDzd: { type: 'integer', minimum: 1, maximum: 50000000 },
                  stock: { type: 'integer', minimum: 0, maximum: 100000, default: 0 },
                  fits: { type: 'string', maxLength: 300, default: '' },
                },
              },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const { items } = req.body;
      const ids = [...new Set(items.map((i) => i.partId))];
      const found = db
        .prepare(`SELECT id FROM parts WHERE id IN (${ids.map(() => '?').join(',')})`)
        .all(...ids)
        .map((r) => r.id);
      const unknown = ids.filter((id) => !found.includes(id));
      if (unknown.length) return reply.code(400).send({ error: 'unknown_part_ids', partIds: unknown });
      return { upserted: upsertOffers(db, req.store.id, items) };
    },
  );

  return app;
}
