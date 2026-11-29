# Mandli Mobile App (Flutter + Dart)

Native cross-platform mobile & tablet app (Android + iOS) for **Mandli Voice Business OS**, using the shared FastAPI backend (`/api/v1/*`) and Stitch fintech design tokens.

## Prerequisites
- Flutter `3.50+` (Dart `3.14+`)
- Android Studio + Android SDK (API 34–36) for Android device builds (`flutter doctor -v`)
- Xcode (macOS) for iOS Simulator / App Store builds

## Quick Start

1. **Sync the 23 Indian language packs from `frontend/src/i18n/`:**
   ```bash
   node scripts/export_i18n_json.mjs
   ```
2. **Install packages & run checks:**
   ```bash
   flutter pub get
   flutter analyze
   flutter test
   ```
3. **Run on Android / iOS:**
   ```bash
   # Against live Render backend (default)
   flutter run

   # Or against local FastAPI backend from Android Emulator
   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000
   ```
4. **Clean-Replace Android APK (Deletes Old Local & Pushed APKs):**
   Every update automatically deletes old local `*.apk` files, removes prior GitHub Actions APK artifacts, and replaces the rolling [`mobile-latest`](https://github.com/yynvr1408/mandli/releases/tag/mobile-latest) GitHub Release APK (`mandli-mobile-latest.apk`).

   ```powershell
   # Local clean rebuild (requires Android SDK installed in Android Studio):
   .\scripts\build_apk_clean.ps1

   # Local clean rebuild + commit & push to main (triggers CI replacement too):
   .\scripts\build_apk_clean.ps1 -Push -CommitMessage "Update mobile app"
   ```

