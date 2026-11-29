# Mandli Mobile App — Flutter & Dart Migration Blueprint

> **Status:** **Phases 0–2 Implemented & Verified on CI (`f62d2cd`)** · Phase 3 Native Hardware Enhancements Remaining.  
> **Scope Isolation:** Replaced legacy Capacitor inside [`mobile-app/`](./) with pure **Flutter 3.50 + Dart 3.14** targeting Android, iOS, and responsive tablets (`com.mandli.businessos`) **without modifying [`backend/`](../backend) or [`frontend/`](../frontend)** for the migration core. Both web (`Netlify`) and mobile (`Flutter`) share `/api/v1/*` and Neon PostgreSQL.

---

## 1. Strategic Objective

Transition `mobile-app/` from Capacitor WebView packaging to a pure native **Flutter + Dart** codebase when ready for App Store / Play Store production capabilities that WebViews cannot deliver well:
- True **on-device offline Indic STT** via FFI/platform channels (`sherpa-onnx` / `whisper.cpp`).
- **Android `NotificationListenerService`** background listener for automatic PhonePe / GPay / Paytm Soundbox alerts without manual webhook triggers.
- **Direct Bluetooth thermal receipt printing** (ESC/POS 58mm / 80mm counter printers).
- Native 60fps gestures, hardware audio focus control, and predictable background sync queues.

---

## 2. Visual & Design System Source

All visual tokens and layouts in Flutter derive directly from your Stitch reference packs and refined Mandli fintech palette:
- [`../stitch_mandli_voice_first_fintech_platform`](../stitch_mandli_voice_first_fintech_platform)
- [`../stitch_mandli_voice_first_fintech_platform_2`](../stitch_mandli_voice_first_fintech_platform_2)

### Design Tokens (`lib/core/theme/mandli_theme.dart`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `surfaceCanvas` | `#F6F7F6` | Neutral alabaster paper background (no pastel green wash) |
| `surfaceCard` | `#FFFFFF` | Primary container with `1px solid #DCE1DD` border |
| `surfaceSubtle` | `#EFF2F0` | Input wells, segmented tabs, table headers |
| `brandPrimary` | `#04432F` | Primary CTAs, active navigation, brand mark |
| `positiveEmerald` | `#0D7A4B` | Cash inflows, reconciled balances, saved states |
| `creditTerracotta` | `#B45309` / `#BD704E` | Pending *udhaar*, overdue dues, low-stock warnings |
| `inkPrimary` | `#111814` | Primary headings & tabular numbers |
| `inkSecondary` | `#556059` | Metadata, sublabels, timestamps |
| `fontFamily` | `Plus Jakarta Sans` + `Inter` + `Noto Sans Devanagari` + `Noto Sans Telugu` | Crisp financial numerals (`FontFeature.tabularFigures()`) + Indic scripts |
| **Radii Discipline** | `12px` cards, `8px` buttons/inputs, `16px` sheets | Crisp enterprise geometry instead of pill/bubble bloat |

### Responsive Navigation Shell
- **Phones (`width < 600dp`):** Bottom `NavigationBar` (`Home`, `Ledger`, center `Voice Counter` FAB, `Udhaar`, `Stock`) + overflow drawer for secondary tools (`Voice Desk`, `UPI Alerts`, `Customers`, `Group Buy`, `Reports`, `Settings`).
- **Tablets / Foldables (`width >= 600dp`):** Persistent `NavigationRail` on left + multi-column master-detail layouts (`SimpleCounter`, `Transactions`, `Udhaar`).

---

## 3. Target Repository Structure (`mobile-app/`)

```text
mobile-app/
├── android/                        # Kotlin platform channel hooks (UPI listener, BT printer)
├── ios/                            # Swift audio session & permissions config
├── assets/
│   └── i18n/                       # Auto-generated 23 JSON packs from frontend/src/i18n/
├── scripts/
│   └── export_i18n_json.mjs        # Single-source sync script (TS i18n -> Flutter JSON)
├── lib/
│   ├── main.dart
│   ├── core/
│   │   ├── config/env_config.dart  # --dart-define=API_BASE_URL, sandbox-* shopId
│   │   ├── network/api_client.dart # Dio client + retry + typed error interceptor
│   │   ├── storage/local_db.dart   # sqflite schema (offline_ops, catalog_cache, aliases)
│   │   ├── theme/mandli_theme.dart
│   │   └── i18n/
│   │       ├── language_pack.dart  # Loader for all 23 Eighth Schedule + English packs
│   │       └── speech_formatter.dart # Natural spoken expansion ("₹300" -> "300 rupees", units)
│   ├── features/
│   │   ├── shell/                  # Responsive shell + quiet Intention Voice Guide bar
│   │   ├── home/                   # Executive KPI overview, 7-day chart, Hear Hisaab
│   │   ├── voice_counter/          # 4-step pipeline, hands-free VAD, Voice "Close" loop
│   │   ├── ledger/                 # Transactions list, revision audit, digital/PDF receipt
│   │   ├── udhaar/                 # Ranked debtors, repayment collection, draft reminders
│   │   ├── inventory/              # Stock register, adjustments, low-stock filters
│   │   ├── payments/               # UPI Soundbox config + Android NotificationListener bridge
│   │   ├── customers/              # Customer directory & account statements
│   │   ├── group_buy/              # Cooperative slab orders
│   │   ├── reports/                # Financial reconciliation & CSV/PDF/JSON export
│   │   └── settings/               # Business profile, 23-language modal, dialect trainer
│   └── services/voice/
│       ├── audio_capture_vad.dart  # `record` PCM/M4A stream + 1.2s RMS silence auto-stop
│       ├── audio_output_bus.dart   # Single-speaker sequence lock (`just_audio` + `flutter_tts`)
│       ├── intention_controller.dart # Route-change proactive briefing + 220ms debounce
│       └── offline_parser.dart     # Deterministic rule parser ported from offlineSync.ts
└── pubspec.yaml
```

---

## 4. Recommended Dart / Flutter Packages

| Capability | Recommended Package | Why |
| :--- | :--- | :--- |
| State Management | `flutter_riverpod` | Compile-safe reactive async state & clean testing |
| Navigation | `go_router` | Deep links, parity with web routes (`/`, `/simple`, `/udhaar`, etc.) |
| Networking | `dio` | Multipart audio uploads (`/voice/transcribe`), cancel tokens (`Abort` equivalent) |
| Offline Storage | `sqflite` + `shared_preferences` | Replaces IndexedDB `offlineSync.ts` + persists `sandbox-*` `shop_id` |
| Cloud Mic + VAD | `record` (`onAmplitudeChanged`) | Real-time dBFS metering for 1.2s silence auto-stop (`AudioRecorder.ts` parity) |
| Audio Playback | `just_audio` + `flutter_tts` | Plays ElevenLabs base64 MP3 (`eleven_flash_v2_5`, `eleven_v3`) + OS fallback |
| Permissions & GPS | `permission_handler`, `geolocator` | Mic permission flow + state-to-language detection |
| Sharing & Export | `share_plus`, `printing`, `pdf` | WhatsApp digital receipts, PDF bills, Bluetooth thermal print phase |
| Native Typography | `google_fonts` | `Plus Jakarta Sans`, `Inter`, Noto Indic fallback |

---

## 5. Architecture Rules to Preserve Parity with Mandli Backend & Web

1. **Single-Source 23-Language Sync (`scripts/export_i18n_json.mjs`):**
   - Never manually re-type `packs_primary.ts` or `packs_scheduled_a/b/c.ts` into Dart maps.
   - Maintain a Node export script that reads `frontend/src/i18n/*` and emits `mobile-app/assets/i18n/<locale>.json` + `domain_translations.json` into Flutter assets.
2. **Backend API Compatibility (`/api/v1/*`):**
   - Preserve `shop_id` header/query isolation (`sandbox-*` UUID persisted on device, or linked shop phone OTP).
   - Inject backend host at build/run time via:
     `flutter run --dart-define=API_BASE_URL=https://<render-service>.onrender.com`
3. **Single-Speaker Audio Bus (`audio_output_bus.dart`):**
   - Mirror the web `speechSeq` monotonic counter + `CancelToken` on `/api/v1/voice/tts` (`25s` timeout for Telugu `eleven_v3`, `12s` for Hindi/English `eleven_flash_v2_5`).
   - Any explicit button press (`Hear Hisaab`, `Tap-to-Hear`, `Confirm`) cancels queued `IntentionController` auto-briefings synchronously before fetching audio so two voices never overlap.
   - Apply `speech_formatter.dart` before `flutter_tts` fallback so currency (`₹`, `Rs.`) and units (`kg`, `l`, `pcs`) speak naturally (`rupees`, `kilograms`, `litres`).
4. **Hands-Free Counter State Machine (`voice_counter/`):**
   - Use `record` amplitude stream (`dBFS`) for automatic end-of-speech upload (`~1.2s` pause) without tapping Stop.
   - Re-arm listening `320ms` after TTS `playerStateStream` completes (with 5-cycle empty-room auto-standby).
   - Intercept localized close commands (`"close"`, `"close mic"`, `"बंद करो"`, `"క్లోజ్"`, `"ఆపు"`, etc.) locally before calling `/voice/interpret` and expose an always-reachable **`Close Voice`** button.
5. **Offline Queue & Deterministic Rules:**
   - Cache items, customers, and learned dialect aliases in `sqflite` (`offline_catalog`) whenever `/api/v1/*` succeeds.
   - Run deterministic offline command parsing in Dart (`offline_parser.dart`) and flush queued mutations to `POST /api/v1/sync/batch` upon `connectivity_plus` reconnect.

---

## 6. Staged Execution Plan (When Ready to Build)

### Phase 0 — Tooling & Scaffold (Day 1)
1. Install Flutter SDK and verify `flutter doctor -v` against Android Studio SDK & JDK 21.
2. Archive current Capacitor files (e.g., move legacy Capacitor config into a git tag before replacing `mobile-app/`), then run `flutter create --platforms=android,ios --org com.mandli.app mobile-app`.
3. Write `scripts/export_i18n_json.mjs` and generate all 23 JSON packs + domain dictionaries into `assets/i18n/`.
4. Set up `MandliTheme`, `EnvConfig`, and `Dio` client (`lib/core/`).

### Phase 1 — Core End-to-End Flow First (Days 2–3)
1. Build **Responsive Shell** (`NavigationBar` / `NavigationRail`, quiet Intention Voice strip, language selector modal, GPS state preset).
2. Implement **`audio_output_bus.dart`** (single-speaker `CancelToken`, ElevenLabs base64 playback, `flutter_tts` fallback).
3. Implement **`audio_capture_vad.dart`** (`record` amplitude VAD + `cancel()` buffer discard).
4. Build **Home Dashboard** (`/` parity: 4 metric KPIs, 7-day cash vs udhaar chart, `Hear Hisaab`).
5. Build **Hands-Free Voice Counter** (`/simple` parity: 4-step pipeline bar, mic console + `Close Voice` button, voice close commands, confirmation card, digital receipt modal).
6. Build **Ledger (`/transactions`) & Udhaar (`/udhaar`)** and verify round-trip persistence against Render + Neon PostgreSQL.

### Phase 2 — Remaining Store Modules (Days 4–5)
1. Build **Stock (`/inventory`)**, **Customers (`/customers`)**, **Voice Desk (`/voice`)**, **UPI Alerts (`/payments`)**, **Group Buy (`/group-buying`)**, **Reports (`/reports`)**, and **Settings (`/settings`)**.
2. Implement `sqflite` `offline_parser.dart` + background `sync/batch` queue verification in airplane mode.

### Phase 3 — Native Differentiators & Release Packaging (Days 6–7)
1. Add Android Kotlin **`NotificationListenerService`** channel to capture real PhonePe / GPay Business / Paytm notifications into `POST /api/v1/payments/upi-webhook` with spoken soundbox readback.
2. Add optional ESC/POS Bluetooth thermal receipt printing (`print` / `blue_thermal_printer`) from `CustomerReceiptModal`.
3. Add Flutter `widget` & `integration_test` suites covering Core Flow + single-speaker audio preemption + offline queue sync.
4. Update [`.github/workflows/build-android-apk.yml`](../.github/workflows/build-android-apk.yml) to use `subosito/flutter-action@v2` and build release split APKs (`flutter build apk --release --split-per-abi`).

---

## 7. Verification Status & Phase 3 Remaining Hardware Hooks
- [x] **Phase 0–2 Complete:** Flutter `3.50.1` scaffold (`com.mandli.businessos`), `export_i18n_json.mjs` (23 language packs), Stitch theme/shell, single-speaker `AudioOutputBus` + `"9200 rupees"` comma sanitization, `record` VAD hands-free counter + `"Close"` loop, `sqflite` offline catalog & `OfflineCommandParser`, all 11 screens, and clean rolling APK CI (`mobile-latest` release).
- [x] `flutter analyze` passes with zero issues (`No issues found!`).
- [x] `flutter test` covers offline parser, currency speech formatting, single-speaker cancellation, all 23 i18n packs, and Core Flow widget transitions (`12/12` passing).
- [ ] **Phase 3 (Upcoming Native Differentiators):** Android `NotificationListenerService` Kotlin listener for background PhonePe/GPay interception, ESC/POS 58mm/80mm Bluetooth thermal hardware printing, and on-device `sherpa-onnx` offline Indic STT models.
