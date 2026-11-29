# Mandli Cloud Deployment Guide — Neon PostgreSQL + Render + Netlify

This setup deploys Mandli cleanly across three fast, free-tier-friendly platforms:
1. **Database:** **Neon Serverless PostgreSQL** (`postgresql+psycopg`, TLS + serverless pre-ping pooling)
2. **Backend API:** **Render** Python Web Service (`render.yaml`, FastAPI + Uvicorn)
3. **Frontend Web App:** **Netlify** CDN (`netlify.toml`, React + Vite SPA)

---

## Step 1 — Create Neon PostgreSQL Database

1. Sign in at **https://console.neon.tech** and create a new project (recommended region close to Render, e.g. **Singapore `ap-southeast-1`** or **Mumbai `ap-south-1`**).
2. Click **Connect** -> choose **Connection string** -> enable **Connection pooling** (`-pooler` hostname) -> copy the URL:
   ```text
   postgresql://neondb_owner:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
3. Notice Mandli automatically handles:
   - Rewriting `postgres://` or `postgresql://` to `postgresql+psycopg://` ([database.py](../backend/app/core/database.py))
   - Ensuring `sslmode=require` on Neon hosts
   - SQLAlchemy `pool_pre_ping=True` and `pool_recycle=280` so Neon serverless auto-suspend/wake never breaks connections
   - Auto-creating all 18 SQL tables and seeding the 30-day Kirana dataset safely on first startup (`AUTO_SEED_DEMO=true`), plus isolated per-browser evaluator workspaces (`sandbox-*` provisioned under a thread-safe `_SANDBOX_SEED_LOCK` so concurrent judges never collide on shared live demos)

---

## Step 2 — Deploy FastAPI Backend on Render

1. Push this repository to GitHub (already configured at `main`).
2. In **Render Dashboard** (`https://dashboard.render.com`), you have two easy options:
   - **Option A — Root Repo Web Service (Default Docker, Zero Root Directory needed):** Click **New +** -> **Web Service** -> connect `yynvr1408/mandli` -> leave **Root Directory** blank and let Render build from the root [`Dockerfile`](../Dockerfile) (`$PORT`-aware).
   - **Option B — Blueprint (`render.yaml`) or Manual Python Runtime:** Click **New +** -> **Blueprint** (auto-reads [`render.yaml`](../render.yaml)), or create a **Web Service** manually with **Root Directory:** `backend`, **Runtime:** Python `3.12`, **Build Command:** `pip install -r requirements.txt`, **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, **Health Check Path:** `/api/v1/health`.
3. Set Environment Variables on Render:
   - **`DATABASE_URL`** = *(paste your Neon pooled connection string)*
   - **`AUTO_SEED_DEMO`** = `true`
   - **`CORS_ORIGIN_REGEX`** = `^https://.*\.netlify\.app$` *(allows all Netlify production & preview domains automatically)*
   - **`CORS_ORIGINS`** = `https://your-site.netlify.app,http://localhost:3000` *(add custom domain later if used)*
   - Optional AI & Voice keys (same 3 keys as `.env.example`):
     - `ELEVENLABS_API_KEY` (EN/HI Flash v2.5 + Telugu v3 + Scribe STT)
     - `GROQ_API_KEY` (fast Whisper STT + Qwen 3.8 27B counter extraction)
     - `GEMINI_API_KEY` (23-language contextual translation + backup extraction)
4. Verify your live backend by opening:
   `https://<your-render-service>.onrender.com/api/v1/health`
   It should return JSON showing `"status": "ok"`, `"database": "postgresql"`, and `"database_connected": true`.

---

## Step 3 — Deploy React Frontend on Netlify

1. In **Netlify Dashboard** (`https://app.netlify.com`), click **Add new site** -> **Import an existing project** -> select your GitHub repo (`yynvr1408/mandli`).
2. [`netlify.toml`](../netlify.toml) automatically sets:
   - **Base directory:** `frontend`
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **SPA Redirect:** `/* -> /index.html (200)` so direct URL loads (`/udhaar`, `/inventory`, `/simple`) work cleanly.
3. In Netlify **Site configuration -> Environment variables**, add:
   - **`VITE_API_BASE_URL`** = `https://<your-render-service>.onrender.com` *(no trailing slash — browser calls Render directly over HTTPS for lowest latency!)*
4. Trigger **Deploy site**. Once live, open your `https://<your-site>.netlify.app` URL and copy it into Render's `CORS_ORIGINS` (already matched automatically by `CORS_ORIGIN_REGEX` for `*.netlify.app`).

---

## Latency & Hackathon Demo Tips

- **Single Monorepo vs. Split Repositories:** Keep `yynvr1408/mandli` as **one GitHub repository** and point Render (`rootDir: backend`) and Netlify (`base: frontend`) directly to their subdirectories via [`render.yaml`](../render.yaml) and [`netlify.toml`](../netlify.toml). Why: [backend/app/core/config.py](../backend/app/core/config.py) loads domain YAML schemas from `../config/business_types` at the repo root, and [mobile-app/scripts/export_i18n_json.mjs](../mobile-app/scripts/export_i18n_json.mjs) exports single-source 23-language JSON assets directly from `../frontend/src/i18n/`. Both Netlify and Render skip unrelated deploys cleanly using monorepo path filtering (enable Render Build Filters `Included Paths: backend/**, config/**`) without breaking cross-folder imports.
- **Direct Render Call (`VITE_API_BASE_URL`) vs Proxy:** Setting `VITE_API_BASE_URL` lets audio/TTS/ledger requests go straight from browser -> Render without an extra Netlify proxy hop, preventing edge proxy timeout issues during cold starts.
- **Native Flutter Mobile Releases (`mobile-app/`):** Every push updating `mobile-app/**` on `main` triggers [`.github/workflows/build-android-apk.yml`](../.github/workflows/build-android-apk.yml), which points Flutter builds to `--dart-define=API_BASE_URL=https://mandli-api.onrender.com`, deletes prior `.apk` artifacts, and updates the rolling [`mobile-latest`](https://github.com/yynvr1408/mandli/releases/tag/mobile-latest) GitHub Release (`mandli-mobile-latest.apk`). Run [`mobile-app/scripts/build_apk_clean.ps1`](../mobile-app/scripts/build_apk_clean.ps1) locally to purge old APKs and rebuild cleanly.
- **Keep Render Warm Before Judging:** Open `/simple` or hit `/api/v1/health` ~30 seconds before presenting so Render free tier & Neon compute wake up cleanly (subsequent requests stay fast).
- **Local Development:** Leave `DATABASE_URL` and `VITE_API_BASE_URL` unset locally — backend runs on SQLite (`./data/mandli.db`) and Vite dev server proxies `/api/*` -> `http://127.0.0.1:8000` automatically.
