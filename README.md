# SafeGuard — Safety-First Navigation & Instant SOS

**HackWithAditya Level 2** full-stack web app (PWA) for people walking alone, combining:
- **R1**: Live Journey Safety Mode (GPS tracking, check-in timer, >200 m route deviation alert, ≤50 m auto-arrival, fake call, shareable `track.html`).
- **R2**: Data-Driven Route Safety Score using real OpenStreetMap (Overpass API) data, approved community hazard reports, and exact day/night formulas.
- **Auth**: Sign In / Sign Up / Sign Out with per-user isolated profiles and saved travel route tracks.

---

## R2 Architecture

```
OSRM Foot Routing (up to 3 alternatives)
        │
        ▼
POST /api/routes/score  ──►  Backend/services/osmService.js (Overpass API + TTL cache)
        │                         • Street lighting (highway + lit)
        │                         • Open shops & POIs (opening_hours)
        │                         • Police stations (amenity=police)
        │
        ├──►  MongoDB `reports` (approved only; ignores rejected/removed)
        │
        ▼
Backend/services/safetyScorer.js
        │  • Segment-wise L, P, Pol, H (0–100)
        │  • Exact Day / Night formula based on estimated segment arrival time
        │  • Data confidence (%)
        ▼
Backend/services/routeScoringService.js
        │  • Length-weighted route score aggregation
        │  • Classifies Safest / Fastest / Balanced using real calculated scores
        ▼
Leaflet Map (frontend/index.html + Backend/app.js)
        • Color-coded segments: Green (70–100), Yellow (40–69), Red (0–39)
        • Click any segment for score breakdown
        • ⓘ "How this score works" popup with formulas & disclaimer
```

---

## Data Sources & OSM Tags

| Factor | Source | Tags / Fields |
|---|---|---|
| Route geometry | OSRM (`router.project-osrm.org/route/v1/foot/`) | GeoJSON polyline, duration, distance (up to 3 alternatives) |
| Street lighting (`L`) | OpenStreetMap Overpass API | `way["highway"]["lit"]` (`lit=yes`, `lit=no`, missing → `unknown`) |
| Open shops & POIs (`P`) | OpenStreetMap Overpass API | `nwr["shop"]`, `nwr["amenity"~"restaurant\|cafe\|pharmacy\|hospital\|clinic\|bank\|atm\|fuel\|fast_food\|convenience\|supermarket"]` + `opening_hours` |
| Police stations (`Pol`) | OpenStreetMap Overpass API | `nwr["amenity"="police"]` |
| Community hazards (`H`) | MongoDB Atlas `Report` collection | `severity` (1–3), `confirmations`, `createdAt`, `status` (ignores `rejected` and `removed`) |

> Note: SafeGuard uses free/open-source OSRM rather than OpenRouteService so no paid API key is required. All geographical data comes from live Overpass API queries (graceful fallback with lower confidence if Overpass is unreachable).

---

## Variable Definitions & Normalization (0–100)

- **`L` — Lighting score**: `lit=yes` → `100`, `lit=no` → `0`. For nearby ways within 60 m, scored by the ratio of `lit=yes` to `lit=yes + lit=no`. If missing/`unknown`, falls back to `50` and reduces confidence.
- **`P` — Open shops/POIs score**: Evaluates each nearby POI's `opening_hours` (within 150 m) against the segment's **estimated arrival time**. Counts only places expected open using a saturating curve: `100 * (1 - exp(-openCount / 3))`.
- **`Pol` — Police proximity score**: Distance from segment midpoint to the nearest `amenity=police` station: `100` at ≤100 m, linear decay to `0` at ≥2500 m.
- **`H` — Community hazard risk**: Sums approved reports within 250 m weighted by severity (`1→15`, `2→30`, `3→50`), distance decay (`1.0` at center to `0.3` at edge), confirmation boost (`min(2.0, 1 + 0.25 * log2(confirmations))`), and exponential time decay (14-day half-life). Clamped to `0–100`.

---

## Exact Day & Night Safety Formulas

Determined per road segment using its **estimated arrival time** (`departureTime + cumulativeDist / totalDist * duration`):

- **Night (6:00 PM – 6:00 AM)**:
  ```text
  Score = clamp((0.40 * L) + (0.25 * P) + (0.20 * Pol) - (0.15 * H), 0, 100)
  ```
  **Maximum theoretical score: 85** (with `L=100, P=100, Pol=100, H=0`).

- **Day (6:00 AM – 6:00 PM)**:
  ```text
  Score = clamp((0.15 * L) + (0.40 * P) + (0.25 * Pol) - (0.20 * H), 0, 100)
  ```
  **Maximum theoretical score: 80** (with `L=100, P=100, Pol=100, H=0`).

These coefficients are used **exactly as specified** without renormalization.

### Color Legend
- **Green (`#16a34a`)**: `70–100`
- **Yellow (`#eab308`)**: `40–69`
- **Red (`#ef4444`)**: `0–39`

### Required Disclaimer
> Safety scores are estimates based on available geographical data and community reports. They do not guarantee personal safety. Missing geographical information may reduce score confidence.

---

## Segment Scoring & Three-Route Comparison

- Each route polyline is divided into road segments (~150 m target, capped at 40 segments per route).
- Every segment stores `{ L, P, Pol, H, period, weights, score, band, confidence, breakdown }`.
- Overall route score is the **length-weighted average** of all segment scores.
- Up to three alternative routes are labeled:
  - **🛡️ Safest**: Highest calculated safety score.
  - **⚡ Fastest**: Shortest estimated duration.
  - **⚖️ Balanced**: Best trade-off between safety and speed among remaining options.

---

## Validation (20 Routes & Pearson Correlation)

Open **Route Validation** from the profile menu (`frontend/validation.html`) to record genuine volunteer assessments:
- Stores `routeId`, `origin`, `destination`, `volunteerScore` (0–100), `modelScore` (0–100), and `assessmentDate` in MongoDB.
- Calculates **Pearson correlation coefficient (`r`)** across all recorded entries.
- Displays assessed count (`n / 20`), whether 20 routes are complete, whether `r ≥ 0.6`, and a Volunteer vs. Model scatter chart.

**Current validation status**: `0 / 20` genuine volunteer assessments recorded (no fabricated data is seeded).

---

## Setup Instructions (One-Command & Manual)

### Option A: One-Command Setup (Windows / Linux / macOS)
- **Windows PowerShell**:
  ```powershell
  .\start.ps1
  ```
- **Linux / macOS**:
  ```bash
  chmod +x start.sh && ./start.sh
  ```
- **Docker Compose**:
  ```powershell
  docker compose up --build
  ```

### Option B: Manual Setup
1. Install backend dependencies:
   ```powershell
   cd Backend
   npm install
   ```
2. Configure `Backend/.env`:
   ```env
   PORT=5000
   MONGO_URI=<your-mongodb-atlas-uri>
   AUTH_SECRET=<random-hmac-secret>
   ADMIN_SETUP_KEY=<random-64-char-hex-key>
   MODERATOR_KEY=<optional-moderator-key>
   ```
3. Start the server:
   ```powershell
   npm start
   ```
4. Open `http://localhost:5000` in your browser.

---

## API Endpoints

### Auth & Profile
- `POST /api/auth/signup` — Create account & receive Bearer token
- `POST /api/auth/signin` — Sign in & receive Bearer token
- `GET /api/auth/me` — Get signed-in user profile *(auth required)*
- `PUT /api/profiles/:id` — Update own profile / SOS contacts *(auth required)*
- `DELETE /api/profiles/:id` — Delete own account, travel routes & journeys *(auth required)*

### R2 Route Safety Scoring & Reports
- `POST /api/routes/score` — Score up to 3 alternative routes using real Overpass OSM + approved reports
- `GET /api/reports` — List active community reports (`?all=1` includes rejected/removed)
- `POST /api/reports` — Submit a community hazard report
- `POST /api/reports/:id/confirm` — Confirm / upvote a report
- `PATCH /api/reports/:id/status` — Update report status (`approved`, `pending`, `rejected`, `removed`)

### R2 Validation
- `GET /api/validation` — List assessments, count (`n/20`), and Pearson correlation (`r`)
- `POST /api/validation` — Add a genuine volunteer assessment
- `DELETE /api/validation/:id` — Remove an assessment

### R1 Live Journeys & Travel Routes
- `GET/POST/PUT/DELETE /api/travelroutes` — Saved trips scoped to signed-in user *(auth required)*
- `POST /api/journeys`, `GET /api/journeys/:id`, `POST /api/journeys/:id/{location,checkin,alert,end}` — Live tracking & alerts

---

## Automated Testing & Performance (NFR)

Run the full unit + end-to-end integration test suite with one command:

```powershell
cd Backend
npm test
```

Run with built-in Node code coverage report (target `≥ 60%`):

```powershell
cd Backend
npm run test:coverage
```

Run the route-scoring performance benchmark (verifies `< 3000 ms` target):

```powershell
cd Backend
npm run perf
```

- **Unit tests (`tests/r2.test.js`)**: Day/night formulas, clamping, lighting normalization, POI `opening_hours`, police proximity, hazard decay/filtering, segment scoring, length-weighted route aggregation, safest route selection, Pearson correlation, and missing geographical data.
- **Integration test (`tests/integration.test.js`)**: Walks end-to-end through user/moderator/admin signup, 3-route scoring under 3s, report submission & moderation (`-5` trust score), RBAC `403` checks, rate limiter `429`, audit log verification, and 20-route Pearson correlation.
- **Live location sync**: Pushes GPS updates on movement (`≥ 25 m`) and via a guaranteed **15-second** heartbeat interval during active journeys.

---

## Limitations

- OpenStreetMap `lit` and `opening_hours` coverage varies by city; missing tags default to neutral lighting (`50`) / excluded unknown hours and lower the displayed confidence percentage.
- Public Overpass API mirrors can occasionally be slow or rate-limited; responses are cached for 10 minutes per bounding box and fail gracefully.
- Because the supplied coefficients sum to `0.85` (night) and `0.80` (day) before subtracting hazards, scores never exceed 85 at night or 80 during the day.
- Validation accuracy depends on collecting 20 genuine volunteer route assessments.
