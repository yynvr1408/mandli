# Prototype deployment: Neon, Render, and Netlify

This repository’s hosted deployment is configured as a **public demo**. It seeds demo records, enables demo-session behavior, and exposes prototype workflows. Do not use it for real customer names, balances, phone numbers, or payment events.

## Local demo

```bash
docker compose up --build
```

Open `http://localhost:3000`. Compose starts the React frontend and FastAPI backend with local SQLite and demo seeding.

## Render API

The checked-in [`render.yaml`](../../render.yaml) defines the backend service named `mandli`, health check `/api/v1/health`, and Python build/start commands. Its demo configuration is explicit:

- `AUTO_SEED_DEMO=true`
- `DEMO_MODE=true`
- `UPI_WEBHOOK_SECRET` unset until an authorized provider is connected

Use the service’s actual `.onrender.com` host in mobile and Netlify settings. The code’s current default is `https://mandli.onrender.com`; `mandli-api.onrender.com` is treated as a retired host and normalized by the mobile client.

`DATABASE_URL` may point to a Neon PostgreSQL URL. The backend normalizes PostgreSQL schemes and enables TLS for Neon. Confirm `/api/v1/health` reports a connected database after deployment.

## Netlify web client

[`netlify.toml`](../../netlify.toml) builds `frontend/` and publishes `dist/`. Set `VITE_API_BASE_URL` to the Render API base URL, for example `https://mandli.onrender.com`, then rebuild the site. The SPA redirect supports refreshing client routes such as `/simple` and `/udhaar`.

## Android release workflow

The [Android workflow](../../.github/workflows/build-android-apk.yml) publishes a versioned GitHub Release for each qualifying push to `main`. It compiles the API base URL from `API_BASE_URL` input, `VITE_API_BASE_URL` repository variable, or the `mandli.onrender.com` default.

Release signing requires all four GitHub secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The same keystore must be preserved for later in-place Android updates. The build now fails if the signing key is absent. Keep the key backed up securely; do not rotate it without an app migration plan. iOS distribution uses TestFlight, the App Store, or managed distribution; the APK updater does not apply to iOS.

## Production launch is not a configuration toggle

Setting `DEMO_MODE=false` only disables the demo session/OTP-preview behavior and demo reset route. SMS OTP delivery and authentication guards on the remaining shop APIs are not complete. Before real data, the team must implement and verify per-shop authorization, token handling, tenant isolation, privacy/export/delete controls, retention, backups/restores, monitoring, incident response, and an authorized payment provider integration. Track these gates in the [implementation review](../quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md).

Keep the hosted demo clearly labeled, use synthetic records only, and verify the speech, ledger, app-update, and provider-simulation paths after each release.
