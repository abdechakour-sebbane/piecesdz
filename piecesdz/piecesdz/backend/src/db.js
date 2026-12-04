import { DatabaseSync } from 'node:sqlite';
import { normalize } from './normalize.js';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stores (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  wilaya_code  INTEGER NOT NULL CHECK (wilaya_code BETWEEN 1 AND 58),
  city         TEXT NOT NULL,
  address      TEXT,
  lat          REAL,
  lng          REAL,
  phone        TEXT,
  hours        TEXT,
  verified     INTEGER NOT NULL DEFAULT 0,
  api_key_hash TEXT UNIQUE,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parts (
  id       INTEGER PRIMARY KEY,
  category TEXT NOT NULL,
  name_fr  TEXT NOT NULL,
  name_en  TEXT NOT NULL,
  name_ar  TEXT NOT NULL,
  aliases  TEXT NOT NULL DEFAULT ''
);

CREATE VIRTUAL TABLE IF NOT EXISTS parts_fts
  USING fts5(search_text, tokenize = 'unicode61 remove_diacritics 2');

CREATE TABLE IF NOT EXISTS offers (
  id         INTEGER PRIMARY KEY,
  store_id   INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  part_id    INTEGER NOT NULL REFERENCES parts(id),
  brand      TEXT NOT NULL DEFAULT '',
  condition  TEXT NOT NULL DEFAULT 'new' CHECK (condition IN ('new', 'used', 'reconditioned')),
  price_dzd  INTEGER NOT NULL CHECK (price_dzd > 0),
  stock      INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  fits       TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (store_id, part_id, brand, condition)
);
CREATE INDEX IF NOT EXISTS idx_offers_part  ON offers(part_id);
CREATE INDEX IF NOT EXISTS idx_offers_store ON offers(store_id);
`;

export function openDb(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

export function insertPart(db, p) {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO parts (category, name_fr, name_en, name_ar, aliases) VALUES (?, ?, ?, ?, ?)')
    .run(p.category, p.nameFr, p.nameEn, p.nameAr, p.aliases ?? '');
  const id = Number(lastInsertRowid);
  const text = normalize([p.nameFr, p.nameEn, p.nameAr, p.aliases, p.category].join(' '));
  db.prepare('INSERT INTO parts_fts (rowid, search_text) VALUES (?, ?)').run(id, text);
  return id;
}

export function insertStore(db, s) {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO stores (name, wilaya_code, city, address, lat, lng, phone, hours, verified, api_key_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      s.name, s.wilayaCode, s.city, s.address ?? null, s.lat ?? null, s.lng ?? null,
      s.phone ?? null, s.hours ?? null, s.verified ? 1 : 0, s.apiKeyHash ?? null,
    );
  return Number(lastInsertRowid);
}

const UPSERT_OFFER = `
INSERT INTO offers (store_id, part_id, brand, condition, price_dzd, stock, fits)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (store_id, part_id, brand, condition) DO UPDATE SET
  price_dzd = excluded.price_dzd,
  stock = excluded.stock,
  fits = excluded.fits,
  updated_at = CURRENT_TIMESTAMP`;

// Inserts or updates many offers atomically.
export function upsertOffers(db, storeId, items) {
  const stmt = db.prepare(UPSERT_OFFER);
  db.exec('BEGIN');
  try {
    for (const i of items) {
      stmt.run(storeId, i.partId, i.brand ?? '', i.condition ?? 'new', i.priceDzd, i.stock ?? 0, i.fits ?? '');
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return items.length;
}
