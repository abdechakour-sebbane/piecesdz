import { normalize } from './normalize.js';
import { WILAYAS_BY_CODE } from './wilayas.js';

// Turns "plaquette frein" into: "plaquette"* AND "frein"*  (prefix match on every word)
export function toFtsQuery(q, op = 'AND') {
  const tokens = normalize(q)
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
    .slice(0, 6);
  if (!tokens.length) return null;
  return { tokens, fts: tokens.map((t) => `"${t}"*`).join(` ${op} `) };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export function wilayaView(code) {
  const w = WILAYAS_BY_CODE.get(code);
  return { code, nameFr: w?.nameFr ?? '', nameAr: w?.nameAr ?? '' };
}

export function storeView(row) {
  return {
    id: row.store_id ?? row.id,
    name: row.store_name ?? row.name,
    wilaya: wilayaView(row.wilaya_code),
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    phone: row.phone,
    hours: row.hours ?? null,
    verified: Boolean(row.verified),
  };
}

const SELECT = `
SELECT o.id AS offer_id, o.brand, o.condition, o.price_dzd, o.stock, o.fits, o.updated_at,
       p.id AS part_id, p.category, p.name_fr, p.name_en, p.name_ar,
       s.id AS store_id, s.name AS store_name, s.wilaya_code, s.city, s.address,
       s.lat, s.lng, s.phone, s.hours, s.verified,
       f.rank AS rank
FROM parts_fts f
JOIN parts  p ON p.id = f.rowid
JOIN offers o ON o.part_id = p.id
JOIN stores s ON s.id = o.store_id
WHERE parts_fts MATCH ?`;

export function searchOffers(db, opts) {
  const { q, wilaya, inStock, make, lat, lng, sort = 'relevance', limit = 30, offset = 0 } = opts;
  const parsedAnd = toFtsQuery(q, 'AND');
  if (!parsedAnd) return { count: 0, results: [] };

  const run = (fts) => {
    let sql = SELECT;
    const params = [fts];
    if (wilaya) { sql += ' AND s.wilaya_code = ?'; params.push(wilaya); }
    if (inStock) sql += ' AND o.stock > 0';
    if (make) { sql += ' AND instr(lower(o.fits), ?) > 0'; params.push(normalize(make)); }
    sql += ' LIMIT 500';
    return db.prepare(sql).all(...params);
  };

  let rows = run(parsedAnd.fts);
  // Nothing matched every word? Fall back to matching any word.
  if (!rows.length && parsedAnd.tokens.length > 1) {
    rows = run(toFtsQuery(q, 'OR').fts);
  }

  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const results = rows.map((r) => ({
    offerId: r.offer_id,
    part: {
      id: r.part_id,
      category: r.category,
      nameFr: r.name_fr,
      nameEn: r.name_en,
      nameAr: r.name_ar,
    },
    brand: r.brand,
    condition: r.condition,
    priceDzd: r.price_dzd,
    stock: r.stock,
    inStock: r.stock > 0,
    fits: r.fits,
    updatedAt: r.updated_at,
    store: storeView(r),
    distanceKm:
      hasCoords && r.lat != null && r.lng != null
        ? Math.round(haversineKm(lat, lng, r.lat, r.lng) * 10) / 10
        : null,
    _rank: r.rank,
  }));

  const byPrice = (a, b) => a.priceDzd - b.priceDzd;
  const stockFirst = (a, b) => Number(b.inStock) - Number(a.inStock);
  if (sort === 'price') {
    results.sort(byPrice);
  } else if (sort === 'distance' && hasCoords) {
    results.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || byPrice(a, b));
  } else {
    results.sort((a, b) => a._rank - b._rank || stockFirst(a, b) || byPrice(a, b));
  }

  const page = results.slice(offset, offset + limit).map(({ _rank, ...rest }) => rest);
  return { count: results.length, results: page };
}
