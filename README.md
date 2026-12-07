# VaniLedger

**Voice-first order, customer and follow-up copilot for Indian B2B merchants.**
After a phone call, the merchant taps one big mic and speaks for five seconds, for example
*"Ramesh Traders ko 10 box primer bhejna hai Friday tak, 5,000 pending"*. VaniLedger turns that into a
structured order, links it with the customer's WhatsApp quote, shows a confirmation card, and puts the
dispatch and the payment follow-up into today's queue.

> It is a phone-first product, so on a desktop the app runs inside a phone frame, with a
> **Demo Controls** panel that simulates what the phone would do by itself (incoming calls,
> WhatsApp messages, noisy audio).

> [!NOTE]
> **Voice notes need a Sarvam API key.** Speech-to-text is Sarvam Saaras v4 (an Indian provider).
> Put `SARVAM_API_KEY=...` in a `.env` file next to `docker-compose.yml` before
> `docker compose up --build` (get a key at https://dashboard.sarvam.ai). Without a key the app still
> runs at http://localhost:3000: typed notes, the sample notes and WhatsApp all work; only the mic is off.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | **React 19 + Vite** (JavaScript / JSX, no TypeScript), React Router, Phosphor icons, GSAP for small motion, self-hosted fonts (Calistoga, Inter, Noto Sans for Devanagari / Gujarati / Tamil / Kannada). Installable PWA. |
| Backend | **Node.js 22 + Express 5**, plain JavaScript (ES modules), **MVC**: `routes → controllers → services → models` |
| Database | **SQLite** via `better-sqlite3` (single file, created and seeded automatically; small forward-only migrations) |
| Speech-to-text | **Sarvam Saaras v4** (cloud, Indian provider) in `codemix` mode, for English, Hindi, Hinglish, Marathi, Gujarati, Tamil and Kannada. Needs `SARVAM_API_KEY`. |
| Order understanding | Own rule-based parser (no LLM): Indic transliteration, per-language lexicons, fuzzy + sound-alike matching, intent rules, confidence scoring |
| Messaging | WhatsApp Business Cloud API webhook format (simulated in the demo) and `wa.me` links for replies |
| Tests | Node's built-in test runner (`node --test`) |
| Packaging | **Docker Compose**: one `app` service (Express serving the API + built React app) |

## Setup

### Option A: Docker (recommended, one command)

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose v2) and an internet connection for the first build.

```bash
git clone <this repo> vaniledger && cd vaniledger
docker compose up --build        # first build takes a few minutes
```

Open **http://localhost:3000**. Useful commands:

```bash
docker compose logs -f app       # backend logs
docker compose down              # stop everything (data is kept in Docker volumes)
docker compose down -v           # stop and delete all data
```

### Option B: run locally without Docker

Requirements: **Node.js 20+** and npm.

```bash
# 1. backend (API on http://localhost:3000, creates and seeds ./server/data/vaniledger.db)
cd server
npm install
npm run dev

# 2. frontend, in a second terminal (UI on http://localhost:5173, proxies /api to :3000)
cd client
npm install
npm run dev

# 3. tests
cd server && npm test
```

Voice notes need `SARVAM_API_KEY` in the environment, e.g. `cd server && node --env-file=../.env src/server.js`. Typing notes and the sample notes work without it.

### Configuration

Every setting has a default; only `SARVAM_API_KEY` is needed, for voice notes. Copy `.env.example` to `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port for the API and the web app |
| `DB_PATH` | `/data/vaniledger.db` (Docker) / `server/data/vaniledger.db` | SQLite database file |
| `SARVAM_API_KEY` | *(empty)* | Sarvam speech-to-text key. Empty = voice notes off (typing still works) |
| `SARVAM_MODEL` | `saaras:v4` | Sarvam speech model |
| `SARVAM_MODE` | `codemix` | English words in English letters, Hindi in Devanagari |
| `TZ` | `Asia/Kolkata` | Timezone for "today" in the dispatch and payment queues |

### What to expect on first start

- The app screen is ready within seconds of the build finishing.
- With `SARVAM_API_KEY` set, the mic works straight away. Without it, the mic is off and the demo panel says
  *"no API key"*; typing notes and the sample voice notes still work.
- Sarvam charges about ₹30 per hour of audio (₹0.50 a minute), billed per second, so a 15-second note costs about ₹0.13.
- Data persists in a Docker volume. Use **Settings → Reset demo data** (or the demo panel) to start over.

## Quick tour (about 2 minutes)

1. **Onboarding:** pick a language (English, हिन्दी, मराठी, ગુજરાતી, தமிழ், ಕನ್ನಡ), read the privacy promise, and import customers from the phone contacts (simulated phone book on desktop; the real Contact Picker on Android Chrome). Uploading a catalog CSV is an optional step.
2. **Home:** today's **dispatch queue**, **follow-ups due** and **payments to collect**, each with one-tap *Done*, *Call* and *WhatsApp reminder*.
3. **Voice note:** tap the mic, or the sample *"Ramesh Traders ko 10 box primer…"*.
   - The **WhatsApp merge card** finds this morning's WhatsApp quote for the same item. Tap **Merge**, then **Confirm**.
4. **Ambiguity:** *"Suresh ko paanch dabba enamel kal bhejna"* highlights the item in amber and offers the top 3 catalog matches.
5. **Partial correction:** say or type *"quantity 15 karo"*. Only that field changes.
6. **Noisy audio:** turn on *Simulate noisy market audio* in the Demo panel. Numbers are **withheld, not guessed**, and you get a *Repeat* button and a keypad fallback.
7. **Call flow:** Demo panel → *Ring phone* → Accept → End. A *"Record a 5-second note?"* prompt appears, with the customer already filled in.
8. **WhatsApp + Decisions:** send *"30 bag ki jagah 25 bag cement, 50 kg wala"* from Khan Contractors. The intent layer reads it as a **change** (30 → 25), finds his open ACC cement order, and puts it in **Decisions** for one-tap confirmation; nothing changes until you confirm. Unclear new orders and all changes/cancellations wait there, and the app greets you with a *"N decisions need you"* sheet when you open it. A message from an unknown number is ignored and not stored.
9. **Multi-item orders and new items:** send the *list* preset ("1. Apex 4 bucket / 2. putty 10 bori / 3. river sand 20 bag"), or say *"Gowda ko 4 bucket tractor, 2 darjan chota brush aur 20 bag river sand"*. It becomes one order with 3 items. "River sand" isn't in the catalog, so it is shown as a **new item**; on confirmation it is added to the catalog automatically (marked *added from an order*) and recognised from then on.
10. **Edit or cancel any order:** tap an order on a customer profile (or *Edit* on a dispatch card). Tapping a dispatch card opens that customer's profile.
11. **Customer profile:** a split timeline (calls & voice notes | WhatsApp), orders, follow-ups and balance, plus delete-all-data.

---

## How it works

```
 Phone / browser                          docker compose
┌──────────────────────────┐      ┌──────────────────────────────────────────────┐
│ React (Vite) PWA         │      │ app  :3000  Node.js + Express (MVC)          │
│  • mic → 16 kHz WAV      │─────▶│   routes → controllers → services → models   │
│    (converted on device) │      │   rule-based parser (no LLM)    SQLite       │
│  • confirmation card     │◀─────│                                              │
└──────────────────────────┘      └──────────────────────────────────────────────┘
   voice clip only → Sarvam Saaras v4 cloud speech-to-text (SARVAM_API_KEY)
```

| Step | What happens | Where |
|---|---|---|
| Capture | Tap-to-record, auto-stop at 15 s, converted to 16 kHz mono WAV in the browser | `client/src/hooks/useRecorder.js` |
| Speech-to-text | **Sarvam Saaras v4** (`codemix` mode: English business words stay in English letters, Hindi words in Devanagari). The merchant's own customer and product names go in as Sarvam `keyterms` to bias recognition. Audio is held in memory only and never stored. | `server/src/services/stt/` |
| Extraction | **Deterministic rule parser, no LLM.** Scripts are transliterated to Roman letters, then per-language word lists find numbers, units, dates, amounts and intent, and fuzzy plus sound-alike matching finds the customer and the product. Runs in under ~10 ms. | `server/src/services/parser/` |
| Intent | Rules detect **change** ("30 ki jagah 25", "10 nahi 12", "change 30 to 25", "kal ki jagah parso"), **cancel** ("cancel kar do", "mat bhejna", "nahi chahiye") and new orders, then match changes to the customer's open order by item and old quantity. | `parser/intent.js`, `services/intentResolver.js` |
| Line items | Notes and messages are split into items at "aur / and / ani / ane / matrum / mattu", commas, new lines and list bullets; each item is parsed on its own, customer/date/amount apply to the whole order. Items share an order (`orders.group_id`). | `parser/items.js`, `services/orderGroups.js` |
| New items | Words between a quantity and nothing in the catalog ("20 bag **river sand**") become a new item for confirmation; confirmed new items are added to the catalog with their spoken name as a nickname. | `parser/items.js`, `Product.ensureFromOrder` |
| Decisions | WhatsApp changes/cancellations, and any new order with an unclear field, are stored as pending decisions and applied only after the merchant confirms or edits them. | `models/Decision.js`, `client/src/screens/Decisions.jsx` |
| Confidence | Every field gets a score. Below 0.75 a number or SKU is **withheld** and the app asks again. Speech engines can hallucinate fluently on noisy audio, so a transcript where most words match nothing known is also treated as noisy. | `parser/index.js → applyConfidenceRules` |
| WhatsApp cross-reference | Same customer + same catalog item within 30 days → Merge / Keep separate. The newest values win, and the older message stays in the timeline. | `services/dedupe.js`, `services/orderService.js` |

### Why no LLM?

Customer names, phone numbers and amounts are personal data under India's **DPDP Act 2023**. Sending
them to an AI vendor is legal with safeguards, but it adds a processor, a contract, cross-border
questions, and a cost that rises with every note. VaniLedger avoids all of that. Only the short voice
clip goes to the speech engine (Sarvam, an Indian provider); extraction,
customers, orders and amounts never leave the VaniLedger server. The vocabulary is
small and fixed (the merchant's own customers and catalog, plus language word lists), so code
extraction is reliable and fast, and it costs nothing per note.

### The parser in brief

- **One transliterator for four scripts.** Devanagari, Gujarati, Tamil and Kannada use the same Unicode layout, so a single offset table romanises all of them (`रमेश → ramesh`, `பத்து → pattu`, `ಹತ್ತು → hattu`), including Hindi schwa deletion.
- **Word lists per language** (`parser/lexicons/`): number words (`dhai sau`, `pannas`, `ஐந்தாயிரம்`), units (`peti`, `bori`, `ಚೀಲ`), dates (`kal`, `udya`, `naalai`, `Friday tak`, `15 tarikh`), intents and pending/received words. Hinglish and English are always on, alongside the language chosen at onboarding.
- **Matching:** Jaro-Winkler on spelling-normalised words plus a consonant "sound key" that ignores voicing and aspiration, so `traders ≈ tredars` and `gowda ≈ gauda`. It also handles Tamil and Kannada case endings (`rameshukku`).
- **Trade units:** the unit list follows India's GST Unique Quantity Codes (BAG, BOX, CTN, BDL, DOZ, PRS, QTL…), plus the words merchants actually say for each (katta, bora, bori, gaddi, peti, dabba, darjan, jodi, peepa…). An unfamiliar word between a number and an item ("10 khokha primer") is kept as the unit instead of being thrown away.
- **Catalog nicknames:** the CSV `aliases` column (`chota primer|primer 1L`) makes slang resolve to the right SKU. A one-word category ("cement", "putty") never silently picks one SKU; only the customer's own recent orders can settle it, otherwise the app asks.
- **Duplicates:** the same phone number is merged automatically. A similar name with a different number triggers a *Same person?* card.

### WhatsApp

`POST /api/whatsapp/webhook` accepts the **WhatsApp Business Cloud API** webhook shape (and a simple
`{from, text}` form). Only numbers that belong to a customer in the app are processed; everything
else is dropped without being stored. Customer messages go through the same parser to become quotes,
orders, or revisions to an open order (*"5 nahi 8 bucket kar dena"*).

---

## Project structure

```
docker-compose.yml        app (port 3000)
Dockerfile                multi-stage: build React → slim Node runtime
server/                   Node.js + Express, MVC, plain JavaScript (ES modules)
  src/config/             defaults for every env var
  src/db/                 schema.sql, connection, seed.js, seed/catalog.csv (30 demo products)
  src/models/             Customer, Product, Order, Payment, FollowUp, WhatsAppMessage, TimelineEvent…
  src/controllers/        dashboard, customer, voice, whatsapp, catalog, queue, settings, demo
  src/routes/             /api routes
  src/services/           parser/, stt/ (Sarvam), dedupe, whatsappSync, orderService, phone, fuzzy
  tests/                  node:test suites (parser in 6 languages, dedupe, CSV import)
client/                   React 19 + Vite, JSX (no TypeScript)
  src/shell/              phone frame + demo panel
  src/screens/            Onboarding, Home, Customers, CustomerProfile, Catalog, Settings
  src/components/         Capture flow, ConfirmCard, MergeCard, NoisyCard, Keypad, CallOverlay…
  src/i18n/               en, hi, mr, gu, ta, kn
```

## Catalog CSV format

```csv
sku,name,brand,unit,price,aliases
AP-PRM-1L,Asian Paints Wall Primer 1L,Asian Paints,box,1850,chota primer|primer ek litre
```

`unit` is one of box, bag, bucket, tin, can, kg, litre, piece, dozen, roll, packet, drum. Rows are
upserted by SKU and new nicknames are merged in. Bad rows are skipped and reported with a reason.
Download the sample from the app (*Catalog → Sample CSV*) or see `server/src/db/seed/catalog.csv`.

## Privacy

- Audio is never written to disk. Only transcripts and structured fields are stored.
- No LLM or chatbot is involved. Extraction runs as code on the VaniLedger server. Speech-to-text is Sarvam, an Indian provider, and only the voice clip is sent.
- WhatsApp: only customers the merchant added are processed.
- Export all data (Settings → Export) and per-customer delete (cascades to every record).

## Known limits

- On desktop, calls and WhatsApp are simulated through the Demo panel. Production would use Android's call-log trigger and the WhatsApp Business webhook.
- The mic and Contact Picker need `localhost` or HTTPS.
- Voice notes need an internet connection and a Sarvam key; there is no offline speech engine.
