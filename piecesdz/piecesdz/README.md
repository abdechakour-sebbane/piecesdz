# Pièces DZ

Find a car part in Algeria without going from shop to shop. Type the name of a part
(piston, filtre à huile, plaquettes, بيستون…), and the app lists the stores that have it,
with price, stock, and how to get there.

This repository has two parts:

- `backend/` – the API (Node.js 22, Fastify, SQLite). Search, store onboarding, stock updates.
- `android/` – the Android app (Kotlin, Jetpack Compose, Material 3).

> **Demo data.** The stores and prices that ship with the backend are fictional, so the app
> has something to show. Turn them off with `SEED_DEMO=false` once real stores are connected.

## Built for Algeria

- **Three languages**: French (default), Arabic and English, switching with the phone's language.
  Arabic gets a proper right-to-left layout.
- **Search that understands how people actually say things**: "plaquettes", "بلاكات" and
  "brake pads" all find the same part. Accents and Arabic diacritics are ignored, and
  typing the first letters is enough ("amortiss" finds *amortisseur*).
- **Prices in DZD** (DA / د.ج), written with Latin digits.
- **All 58 wilayas** as a filter.
- **Phone-first**: one tap to call the store, one tap to open directions in the maps app.

## Run the backend

Needs Node.js 22.13 or newer.

```bash
cd backend
npm install
npm start          # http://localhost:3000, creates and fills a local SQLite file
npm test           # 9 tests
```

Try it:

```bash
curl "http://localhost:3000/api/v1/search?q=plaquettes&wilaya=16&sort=price"
curl "http://localhost:3000/api/v1/search?q=مكبس"
```

With Docker instead (from the repository root, not `backend/`):

```bash
echo "ADMIN_TOKEN=$(openssl rand -hex 24)" > .env
docker compose up --build
```

### API

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/v1/search?q=` | public | Search. Filters: `wilaya`, `make`, `inStock`; `sort=relevance\|price\|distance` (with `lat`/`lng`); `limit`, `offset` |
| GET | `/api/v1/stores/:id` | public | Store details |
| GET | `/api/v1/wilayas` | public | The 58 wilayas |
| GET | `/api/v1/parts` | public | Part catalog (ids used by stores when pushing stock) |
| POST | `/api/v1/admin/stores` | `x-admin-token` | Add a store; returns its API key once |
| PUT | `/api/v1/inventory` | `x-api-key` | A store pushes its prices and stock (up to 500 items per call) |

### Connecting stores

This is the heart of the project, so it is built in from the start. Each store gets its own
API key (stored hashed). Anything that can send an HTTP request can keep a store's stock up to
date: a small script reading the store's spreadsheet, its existing software, or later a simple
web dashboard.

```bash
# 1. You create the store
curl -X POST localhost:3000/api/v1/admin/stores \
  -H "x-admin-token: $ADMIN_TOKEN" -H "content-type: application/json" \
  -d '{"name":"Auto Pièces Tizi","wilayaCode":15,"city":"Tizi Ouzou","phone":"0550 00 00 00","lat":36.7169,"lng":4.0497}'
# -> {"storeId":12,"apiKey":"pdz_..."}

# 2. The store pushes its stock (sending the same item again updates it)
curl -X PUT localhost:3000/api/v1/inventory \
  -H "x-api-key: pdz_..." -H "content-type: application/json" \
  -d '{"items":[{"partId":1,"brand":"Mahle","priceDzd":3100,"stock":6,"fits":"Renault Symbol, Dacia Logan"}]}'
```

## Run the Android app

1. Start the backend (above).
2. Open the `android/` folder in Android Studio and let it sync (it creates the Gradle wrapper).
3. Run on an emulator. The debug build talks to `http://10.0.2.2:3000/`, which is how the
   emulator reaches your computer.

For a real phone, change `API_BASE_URL` in `android/app/build.gradle.kts` to your computer's
local address, or to your deployed server. Release builds expect HTTPS.

## Put it on GitHub

Create an empty repository on github.com (no README, no .gitignore), then from this folder:

```bash
git init -b main
git add .
git commit -m "Initial commit: Pièces DZ backend and Android app"
git remote add origin https://github.com/YOUR-USERNAME/piecesdz.git
git push -u origin main
```

## Known gaps and next steps

- **The Android app has not been compiled or run yet.** It was written without access to the
  Android toolchain. Expect to fix a few small things on first sync (library versions are
  pinned a bit conservatively; Android Studio will suggest upgrades).
- Arabic part names and dialect aliases are a first pass. A native review would improve them.
- "Nearest first" sorting works in the API (`sort=distance`) but the app does not yet ask for
  location permission.
- No launcher icon yet.
- Stores can only be added by the admin. A store dashboard and CSV/Excel import would make
  onboarding much easier.
- SQLite is fine for an MVP. When traffic grows, move to PostgreSQL; the database code is
  isolated in `backend/src/db.js` and `backend/src/search.js`.
- Not covered yet: user accounts, favourites, price alerts, reservations, reviews.
