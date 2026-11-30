# Mandli mobile app

Flutter client for the Mandli shop-ledger prototype. The app shares the FastAPI API with the web client. The current voice workflow is active in English, Hindi, and Telugu; additional UI language packs are not fully voice-supported or linguistically validated.

The same supplied Mandli store icon is used in the app header and native launcher icons. The canonical image and regeneration instructions are in [`assets/branding`](../assets/branding/mandli-store-icon.png) and [`docs/architecture/BRAND_ASSETS.md`](../docs/architecture/BRAND_ASSETS.md).

## Prerequisites

- Flutter 3.50+ and Dart 3.14+
- Android Studio and Android SDK for Android builds
- Xcode on macOS for iOS simulator/archive builds

## Run locally

From the repository root:

```bash
node mobile-app/scripts/export_i18n_json.mjs
cd mobile-app
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000
```

The Android emulator URL above expects the FastAPI service on the host at port 8000. Physical devices need a reachable LAN address. Do not connect the public demo to real merchant data.

## Android app updates

The Android updater checks public, versioned GitHub Releases, downloads an APK, and uses Android’s package installer. Android may require the user to allow Mandli to install packages. Returning from Settings refreshes this permission state.

Release workflow: [`.github/workflows/build-android-apk.yml`](../.github/workflows/build-android-apk.yml). Each release is tagged `mobile-v<version>-build.<run>`. Releases require the same Android signing key across builds and the four `ANDROID_*` GitHub secrets listed in the root README. Missing signing configuration fails the release build.

The updater does not install iOS apps. Use TestFlight, App Store, or managed distribution for iOS.

## Prototype limits

- Seeded ledger entries and sample UPI alerts are simulated.
- Offline speech recognition is unavailable. Limited offline text/rule-based entry and queued synchronization are separate capabilities.
- Unknown customer and product names may need pronunciation aliases; device and browser TTS voices differ.
- Read [the product brief](../docs/product/PRODUCT_BRIEF.md) and [implementation review](../docs/quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md) before evaluating the prototype.
