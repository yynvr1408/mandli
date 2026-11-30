# Mandli

<p align="center"><img src="assets/branding/mandli-store-icon.png" alt="Mandli voice ledger store icon" width="180"></p>

**Mandli is a voice-first shop-ledger prototype.** It tests whether a small shop owner can record a sale, customer credit, purchase, or repayment by speaking, reviewing the proposed entry, and confirming it before it is saved.

## The problem in plain language

A shopkeeper may write sales in a paper khata, remember customer credit separately, and hear payment confirmations from another app. Later, those records need to be reconciled. Mandli explores one careful workflow that turns a spoken instruction into a draft ledger entry and reads it back before saving.

Think of Mandli as a counter clerk who listens, writes a line in the khata, reads the amount back, and waits for the shopkeeper’s “yes.” For example, ₹7,450 is now spoken as “seven thousand four hundred and fifty rupees.” The shopkeeper remains in control of what gets saved.

**Current status:** prototype. Seeded transactions, customers, stock, group-buying quotes, and UPI alerts are demo data. No bank or payment app is connected. The hosted Render configuration is public demo mode; do not enter real customer or payment information.

## What works today

- Web client: React, TypeScript, Vite.
- Mobile client: Flutter for Android and iOS; the in-app APK updater is Android-only.
- API and ledger: FastAPI, SQLAlchemy, SQLite locally, PostgreSQL supported for deployment.
- Review-before-save voice flow for supported sales, purchases, expenses, credit sales, repayments, and shop questions.
- Deterministic integer-paise calculations and ledger/customer/stock/report/receipt views.
- Active voice locales: English, Hindi, and Telugu. The other 20 UI language packs are not validated as end-to-end voice experiences.
- Limited offline typed/rule-based entry queue. Offline speech recognition is not implemented.
- Versioned Android APK releases through GitHub Releases. Release signing secrets must be configured; the build now fails instead of publishing a debug-signed release.

## Prototype boundaries

- UPI alerts are simulated samples. Live provider webhooks, settlement reconciliation, and automatic bank/payment-app notifications are not connected.
- Group-buying participants and supplier quotes are simulated, not real partners or orders.
- Android APK updates require a matching signing key and Android install permission. iOS uses a separate release channel.
- Speech input and output depend on browser/device support and optional cloud voice services. Unknown names and local vocabulary need more pronunciation QA.
- The 23-language UI pack count does not mean each translation or pronunciation has been reviewed by fluent speakers.
- Demo-mode OTP preview and session behavior are not production authentication. Per-shop API authorization and SMS OTP delivery must be completed before handling real merchant data.

## Start the local demo

```bash
docker compose up --build
```

Open <http://localhost:3000>. The backend seeds a demo kirana shop. Use the demo data only.

## Development checks

### Backend

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m pytest tests -q
```

### Web

```bash
cd frontend
npm ci
npm run test:speech
npm run build
```

### Flutter mobile

```bash
node mobile-app/scripts/export_i18n_json.mjs
cd mobile-app
flutter pub get
flutter analyze
flutter test
```

The Android release workflow also runs Flutter analysis/tests and builds a versioned release APK. It requires `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` GitHub secrets.

## Project map

| Folder | Purpose |
| --- | --- |
| `backend/` | FastAPI routes, voice pipeline, ledger services, database models, and tests |
| `frontend/` | React web client, language packs, speech services, and browser e2e flow |
| `mobile-app/` | Flutter app, offline store/parser, Android updater, iOS shell |
| `config/business_types/` | Kirana and tailoring business configuration |
| `docs/` | Product brief, architecture, market/launch plan, demo script, implementation review |
| `output/` | Generated investor pitch deck and demo deliverables |

Start with [the document index](docs/README.md), [product brief](docs/product/PRODUCT_BRIEF.md), [market gap and launch plan](docs/market/MARKET_GAP_AND_LAUNCH.md), and [implementation review](docs/quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md).

## Demo and pitch files

- [Three-minute YouTube demo plan](docs/demo/YOUTUBE_DEMO_PLAN.md)
- [Timed voice-over script](docs/demo/YOUTUBE_DEMO_SCRIPT.md)
- [Pitch deck narrative](docs/pitch/PITCH_DECK_CONTENT.md)
- [Pitch deck (editable PowerPoint)](output/presentations/mandli-pitch-deck-v2.pptx)
- [Pitch deck (PDF)](output/pdf/mandli-pitch-deck-v2.pdf)
- [Product demo (MP4, 2:59)](output/demo/mandli-youtube-demo.mp4)
- [Demo captions (SRT)](output/demo/mandli-youtube-demo.srt) and [voice-over audio](output/demo/mandli-youtube-demo-voiceover.wav)

The demo is prepared for YouTube upload as Public or Unlisted after review. It has not been uploaded. The draft narration uses a local Windows system voice; record a natural human voice before a public launch.

The market opportunity is still a hypothesis. The next step is shopkeeper discovery and a small, measured pilot, not a broad launch claim.
