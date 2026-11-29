# Mandli Cross-Platform Mobile & App (`mobile-app/`)

Standalone **Android + iOS + Responsive PWA** wrapper built from 100% of our existing Mandli React/TypeScript prototype (`frontend/src`) and Stitch Kirana UI design system (`stitch_mandli_voice_first_fintech_platform/mandli_system/DESIGN.md`) using **Capacitor 8** + **Vite**.

## Why Capacitor 8 Here (and Flutter Compatibility Note)
- **Flutter Compatibility:** Flutter compiles Dart UIs cleanly for Android/iOS/Web, but switching to Flutter would require rewriting all ~6,000+ lines of React, TypeScript, Tailwind CSS, 23-language translation packs, IndexedDB offline queuing, Web Audio earcons, and Stitch UI screens into Dart from scratch — and neither `flutter`/`dart` nor the Android SDK (`adb`) is installed on this machine.
- **Capacitor 8 + PWA Approach:** Automatically syncs and builds the entire existing verified prototype source code into native Android (`mobile-app/android/`), iOS (`mobile-app/ios/`), and offline-cached PWA web (`mobile-app/dist/`) bundles cleanly on a single responsive codebase.

## Scripts & Build Commands
```bash
cd mobile-app
npm install
npm run sync:source   # Syncs latest frontend/src (4-step pipeline, sandbox isolation, offline catalog, audio unlock) + Stitch tokens
npm run build         # Syncs + typechecks (tsc -b) + builds mobile-app/dist + PWA shell
npx cap sync          # Updates android/ & ios/ native bundles and plugins
```

## Connecting to Live Render + Neon Backend
Copy `.env.example` to `.env` before building if pointing native Android/iOS/PWA builds at your hosted Render API:
```env
VITE_API_BASE_URL=https://mandli-api.onrender.com
```
For local testing against localhost (`npm run dev`), leave `VITE_API_BASE_URL` blank — Vite proxies `/api/*` -> `http://127.0.0.1:8000` on port `3001`.

## Native Compilation & Getting the `.apk` File
- **Option 1 — Cloud Build via GitHub Actions (No Local Android SDK Needed):**
  - Pushing changes (or clicking **Run workflow** under **GitHub Actions -> Build Mandli Android APK**, [build-android-apk.yml](../.github/workflows/build-android-apk.yml)) compiles `mobile-app/android/app/build/outputs/apk/debug/app-debug.apk` on Ubuntu + Java 21 + Android SDK 36 and attaches **`mandli-android-debug-apk`** directly for download. You can pass your Render `https://<your-render>.onrender.com` URL in the manual `api_base_url` input before downloading.
- **Option 2 — Local Android APK / AAB (`mobile-app/android/`):** Open in **Android Studio** (`npm run android:open`) or install Android SDK (Platform 36 + Build-Tools 36) and run `./gradlew assembleDebug` to generate `mobile-app/android/app/build/outputs/apk/debug/app-debug.apk`. Permissions for `RECORD_AUDIO`, `ACCESS_COARSE_LOCATION`, `POST_NOTIFICATIONS`, `MODIFY_AUDIO_SETTINGS`, and `VIBRATE` are pre-configured in `AndroidManifest.xml`.
- **Option 3 — iOS IPA (`mobile-app/ios/`):** Open `ios/App/App.xcworkspace` / Xcode (`npm run ios:open`) on **macOS with Xcode**. Usage descriptions (`NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `NSLocationWhenInUseUsageDescription`) are pre-configured in `Info.plist`.
