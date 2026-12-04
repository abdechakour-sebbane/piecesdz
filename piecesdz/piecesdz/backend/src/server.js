import { openDb } from './db.js';
import { buildApp } from './app.js';
import { seedIfEmpty } from './seed.js';

const port = Number(process.env.PORT ?? 3000);
const dbPath = process.env.DB_PATH ?? './data/piecesdz.sqlite';
const adminToken = process.env.ADMIN_TOKEN ?? '';
const seedDemo = (process.env.SEED_DEMO ?? (process.env.NODE_ENV === 'production' ? 'false' : 'true')) === 'true';

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });

const db = openDb(dbPath);
if (seedDemo) seedIfEmpty(db);

const app = await buildApp({ db, adminToken, logger: true });
await app.listen({ port, host: '0.0.0.0' });
