# zLens: centralized website analytics with AI insights

zLens is one analytics platform for every zPROx product. Each website installs a one-line
JavaScript snippet; every visitor interaction is sent to a FastAPI backend, stored in PostgreSQL,
turned into metrics with Python, explained in plain English by AI, and shown on a React dashboard
with a site selector.

> Built for the zPROx Data Scientist assignment. Three demo products are connected:
> **zVerse** (AI learning platform), **zForge** (training academy) and **zOps** (Pro IT Bridge operations portal).

---

## Architecture

```
 zVerse / zForge / zOps  (HTML, CSS, JS)
        │  <script src=".../zlens.js" data-site="ZL-XXXXXXXX">
        ▼
 FastAPI backend (Python) ── /api/collect ── validate (Pydantic) → check domain → drop bots
        │                                     → classify source/device/country → store
        ▼
 PostgreSQL (Neon)   users · websites · sessions · events · recordings · funnels
        │
        ▼
 Analytics engine (pandas + SQL) ──► AI insights (rules + z-score anomalies → Gemini, grounded)
        │
        ▼
 Dashboard APIs (JWT) ──► React dashboard (Vite + Recharts + rrweb player)
```

| Part | Folder | Technology |
|---|---|---|
| Tracking script | `backend/static/zlens.js` | Plain JavaScript, rrweb for replay |
| Backend API | `backend/app` | Python, FastAPI, Pydantic, SQLAlchemy, PyJWT, bcrypt |
| Analytics + AI | `backend/app/analytics`, `backend/app/ai` | pandas, statistics, Gemini API |
| Database | Neon PostgreSQL (SQLite fallback for quick local tests) | |
| Dashboard | `dashboard/` | React 18, Vite, Recharts, rrweb |
| Demo websites | `demo-sites/` | HTML, CSS, JavaScript |
| Tests | `backend/tests` | pytest (unit + API) |

---

## Features

### Core (assignment)
- **Add a website → unique snippet**: tracking IDs like `ZL-8F3K2A9Q`, copy-ready `<script>` tag, install status
- **Page views, unique visitors, sessions, time on page, bounce rate** (definitions below)
- **Traffic source**: direct, search, social, referral (+ UTM campaigns)
- **Device, browser, OS and country**
- **Dashboard per website** with date filters (today / 7 / 30 / 90 days / custom) and charts
- **One login, many websites**, switchable from the site selector

### Advanced (bonus)
- **Click heatmaps per page**, drawn on the live page (plus mouse-movement heatmaps)
- **Scroll-depth tracking** (share of views reaching 25 / 50 / 75 / 100%)
- **Session recordings and replay** (rrweb; every input is masked)
- **Custom events** (`zlens.track()` or `data-zlens-event`) and automatic form tracking
- **Funnels** with a builder and drop-off per step
- **AI insights**: plain-English summary and suggestions per site, grounded in verified numbers

### Extensions
- **Plain-English summary**: the Summary page opens with one sentence on how the site did, and every metric has a "?" explanation
- **Friendly names**: clean page URLs (`/courses`, not `/courses.html`) and clicks named by the button text people see
- **All websites view**: all products side by side
- **Realtime**: active visitors and a live event stream
- **Frustration detection**: rage clicks, dead clicks, abandoned forms, JS errors → score per page
- **Anomaly detection**: z-score against the previous 14 days (+25% minimum change)
- **Ask zLens**: questions in plain English, answered only from verified metrics

### Dashboard sections
| Group | Sections |
|---|---|
| Start here | Summary · Live now · All websites |
| Reports | Traffic sources · Visitors · Pages |
| Advanced (bonus) | AI insights · Click heatmaps · Scroll depth · Clicks & funnels · Session replays · Frustration |
| Setup | Websites & snippet |

### Demo websites
- **zVerse**: course catalogue with search and filters, course pages with tabs, enrollment, and a working **AI tutor chat** (guided course finder, fees, batches)
- **zForge**: program tracks with syllabus, mentor profiles, call booking, webinar sign-up and a 3-step application
- **zOps**: PROITBRIDGE operations portal: mentors submit students → finance records payments → ops issues printable certificates (course or internship)

---

## Metric definitions

| Metric | Definition |
|---|---|
| Page views | Number of `pageview` events |
| Unique visitors | Distinct visitor IDs (random ID in the browser's localStorage) |
| Sessions | Visits started in the range; a visit ends after 30 minutes without activity |
| Avg. time on page | Mean active time per page (tab in background not counted), capped at 30 min |
| Bounce rate | Visits with exactly one page view ÷ all visits × 100 |
| Traffic source | UTM tags → campaign; no referrer / same site → direct; search engine → search; social network → social; else referral |
| Country | Hosting platform's country header, else the browser's time zone. IP addresses are never stored |
| Scroll reach | Share of page views whose deepest point reached each mark |
| Funnel | Visits completing step 1, then step 2… in that order |
| Frustration score | (3 × rage + dead + 2 × abandoned forms + 2 × errors) per 100 page views |

Each definition has a unit test in `backend/tests/test_metrics.py`.

---

## Run it on your laptop (Windows)

Needs Python 3.12+ and Node.js 20+.

```bash
# 1. Backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # then put your Neon DATABASE_URL in .env
pytest -v                         # 14 tests
python -m scripts.setup_demo --email you@example.com --password "YourPass123" --name "Your Name" --simulate-days 30
uvicorn app.main:app --reload     # http://localhost:8000/docs

# 2. Demo websites (second terminal, from the zlens folder)
python demo-sites/serve_sites.py  # zVerse :5501 · zForge :5502 · zOps :5503

# 3. Dashboard (third terminal)
cd dashboard
npm install
npm run dev                       # http://localhost:5173
```

`--simulate-days 30` adds 30 days of **simulated** history so trends and anomaly detection have data.
Every simulated visit is flagged (`sessions.simulated = true`) and the dashboard shows the simulated
share. Clicks, heatmaps and recordings are never simulated.

---

## Deploy (free tiers)

1. **Database**: Neon PostgreSQL (connection string in `DATABASE_URL`).
2. **Backend**: Render → New → Web Service from this repo, root directory `backend`,
   build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   Environment: `DATABASE_URL`, `JWT_SECRET`, `PUBLIC_API_URL`, optional `GEMINI_API_KEY`. (`render.yaml` describes the same.)
3. **Dashboard**: Vercel → import repo, root directory `dashboard`, framework Vite,
   env `VITE_API_URL=https://<your-render-app>.onrender.com`.
4. **Demo sites**: Vercel → three projects with root directories `demo-sites/zverse`, `demo-sites/zforge`, `demo-sites/zops`.
5. Run `python -m scripts.setup_demo ... --host https://<your-render-app>.onrender.com` against the Neon
   database to write the live backend address into the demo sites, then push again.

---

## Security and privacy

- Passwords hashed with bcrypt; login with signed JWTs (72 h)
- Every analytics endpoint checks the website belongs to the logged-in user (404 otherwise)
- `/api/collect` checks the tracking ID and the request's domain; bots are dropped; payload size and fields are validated
- Secrets only in `.env` / hosting settings (`.env` is git-ignored)
- No names, emails, IPs or typed text collected from visitors; session replay masks every input
- The AI receives only aggregate metrics, and answers containing numbers that are not in the data are rejected

## Limitations and next steps

- Country from time zone is approximate when no hosting country header is available
- Analytics are computed per request with pandas; at large scale, move aggregation to SQL / materialised daily tables
- Tables are created on start-up; a production team would add Alembic migrations
- Next: email alerts for anomalies, forecasting, A/B testing, cookie-consent banner integration
