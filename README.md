# VayuRaksha AI — Urban Air Quality & Winter Smog Assistant

VayuRaksha AI is an enterprise-grade, bilingual (English / हिन्दी) React, TypeScript, and Tailwind CSS dashboard built to help Indian households, commuters, and Resident Welfare Associations (RWAs) respond to severe winter air pollution with medically grounded precautions, quantified low-emission daily swaps, and verifiable hyper-local data.

---

## 1. Chosen Vertical

**Environmental Health, Urban Air Quality & Climate Action (Indian Winter Smog Crisis)**

Every winter, North Indian urban corridors (Delhi NCR, Gurugram, Noida, Ghaziabad, Lucknow, Patna) and major metros (Mumbai, Kolkata) experience hazardous PM2.5 and PM10 spikes triggered by thermal inversion, vehicular NO2, biomass/waste burning, and indoor combustion. Most families lack affordable air purifiers, actionable exposure math, or localized Hindi guidance. VayuRaksha AI bridges live environmental telemetry with practical, zero-cost household and community interventions.

---

## 2. Approach & Logic

VayuRaksha AI follows a **hybrid deterministic + grounded GenAI architecture**:

1. **Deterministic Environmental Physics & Math (`src/utils/impactCalculator.ts`)**:
   - **Indian CPCB NAQI Engine**: Computes official 0–500 National Air Quality Index sub-indices across PM2.5, PM10, and NO2 breakpoints rather than relying solely on US AQI.
   - **Berkeley Earth Cigarette Equivalence**: Translates ambient PM2.5 (`µg/m³ / 22`) into intuitive daily cigarette equivalents alongside an indoor exposure modifier accounting for purifier type (`None`, `Budget DIY`, `True HEPA`) and indoor pollution habits (`Agarbatti/Dhoop`, unvented gas cooking, dry sweeping, peak-hour window ventilation).
   - **Quantified Swap Engine**: Deterministically calculates daily `g CO2` saved, `µg/m³ PM2.5` avoided, and monthly `₹` savings across commute, indoor, and energy/waste habits so figures remain mathematically grounded and auditable.
2. **Grounded Generative AI (`server.ts` + `gemini-2.5-flash`)**:
   - **Structured 5-Card Action Plan (`POST /api/advice`)**: Uses `@google/genai` with `responseMimeType: "application/json"` and a strict `responseSchema` grounded in the deterministic metrics.
   - **Google Maps Grounding (`POST /api/maps-safe-zones`)**: Uses `tools: [{ googleMaps: {} }]` + `retrievalConfig.latLng` to retrieve verified nearby parks, Metro stations, and indoor clean-air shelters with clickable `groundingChunks.maps.uri` citations.
   - **Google Search Grounding (`POST /api/grap-feed`)**: Uses `tools: [{ googleSearch: {} }]` to pull real-time CAQM GRAP (Stages I–IV) restrictions, school closure/hybrid orders, and wind dispersion updates with verifiable `groundingChunks.web.uri` links.
   - **Context-Aware VayuMitra Chatbot (`POST /api/chat`)**: Automatically injects the user's selected city, live AQI/PM2.5/NO2 readings, purifier status, vulnerable members, and language into `systemInstruction`.
3. **Graceful Deterministic Fallback**: Every AI and live telemetry workflow degrades seamlessly to a comprehensive rule-based engine if offline, rate-limited, or running without an API key—ensuring zero crashes or unhandled promise rejections.

---

## 3. How the Solution Works

```text
├── server.ts                         # Express + Vite server with 16kb limit, security headers & 4 Gemini endpoints
├── vercel.json                       # Deployment security headers (nosniff, DENY, Referrer-Policy) & SPA rewrites
├── src/
│   ├── types/airQuality.ts           # Strict TypeScript domain interfaces (zero `any`)
│   ├── data/citiesAndPresets.ts      # 9 Indian city stations, 4 winter smog presets, full EN/HI dictionary
│   ├── utils/
│   │   ├── impactCalculator.ts       # Pure CPCB NAQI, cigarette equivalent & CO2/PM2.5/INR calculations
│   │   ├── impactCalculator.test.ts  # Boundary & branch unit tests (0, 50, 100, 200, 300, 400, 500+)
│   │   ├── security.ts               # Web Crypto 256-bit AES-GCM storage, XSS/URL guards, Anti-Leak Shield
│   │   └── security.test.ts          # Encryption, tamper rejection, XSS, URL safety & rate-limiter tests
│   ├── services/
│   │   ├── aqiService.ts             # Memoized + AES-256 cached Open-Meteo fetcher with AbortController timeout
│   │   ├── aqiService.test.ts        # Live fetch, encrypted cache, malformed JSON & timeout unit tests
│   │   ├── geminiService.ts          # Rate-limited /api/advice client + deterministic bilingual fallback
│   │   └── groundingService.ts       # Google Maps Grounding, Search Grounding & VayuMitra Chat clients
│   └── components/
│       ├── Header.tsx                # Top bar with "256-Bit AES Encrypted Session" badge & "Wipe Encrypted Data"
│       ├── ScenarioBar.tsx           # 4 one-click real-life Indian winter smog scenario presets
│       ├── ProfilerForm.tsx          # Household vulnerability, purifier, commute, indoor & RWA profiler
│       ├── ImpactDashboard.tsx       # Live AQI telemetry strip + 5 structured action cards
│       ├── GrapAdvisoryFeed.tsx      # Live Smog & GRAP Advisory Feed with verifiable source links
│       ├── SafeZoneExplorer.tsx      # Lazy-loaded India AQI Hotspot Map & Google Maps Safe-Zone Explorer
│       ├── CommunityModal.tsx        # Lazy-loaded bilingual English/हिन्दी RWA WhatsApp notice modal
│       └── VayuMitraChat.tsx         # Lazy-loaded collapsible context-aware AI assistant
```

### User Flow
1. **Instant Scenario Testing or Live City Selection**: Users click one of 4 realistic Indian winter smog presets (e.g., *Severe Delhi Smog AQI 460 — Family with Elderly & Infant, No Air Purifier*) or select any of 9 Indian cities to fetch live Open-Meteo PM2.5, PM10, NO2, and US/Indian AQI data.
2. **Household Profiling & Bilingual Toggle**: Families toggle vulnerable groups, purifier availability, commute mode/distance, indoor habits, and optional RWA name—switching seamlessly between **English** and **हिन्दी**.
3. **Actionable 5-Card Plan, GRAP Feed & Safe-Zone Explorer**: Users receive urgent medical alerts, 3 quantified routine swaps, zero-cost IAQ fixes, lung/neighborhood science explainers, ready-to-copy bilingual RWA WhatsApp circulars, live GRAP updates, and nearby safe zones via Google Maps Grounding.
4. **Follow-Up Guidance**: Users open **VayuMitra AI** to ask personalized follow-up questions with full live profile and AQI context.

---

## 4. Security & Privacy Architecture

- **Zero Hardcoded Secrets & Server-Side Key Isolation**: `GEMINI_API_KEY` is read strictly on the server via `process.env.GEMINI_API_KEY` in `server.ts`. No `.env` file or literal key exists anywhere in the repository; only `.env.example` is committed.
- **256-Bit AES-GCM Encrypted Local Storage**: `src/utils/security.ts` uses browser-native Web Crypto API (`window.crypto.subtle`) with `PBKDF2-HMAC-SHA256` (15,000 iterations), per-record random 128-bit salts, and random 96-bit IVs to encrypt `localStorage` preferences and AQI caches (`aes256:<envelope>`). GCM authentication tags automatically reject tampered ciphertexts.
- **Session Shield & One-Click Data Erasure**: The header displays a **"256-Bit AES Encrypted Session"** status indicator and a **"Wipe Encrypted Data"** button that immediately clears all encrypted `localStorage` keys and in-memory caches.
- **Anti-Leak Shield**: `redactSensitiveError()` and `containsSensitiveSecret()` scrub key/token patterns and internal environment references before any error response leaves the server or reaches the UI.
- **XSS Prevention & Strict URL Validation**: `sanitizeText()` and `validateHouseholdProfile()` strip `<script>`/`<style>`/`<iframe>` tags, HTML markup, inline event handlers, and unsafe URI schemes (`javascript:`, `data:`, `vbscript:`). No `dangerouslySetInnerHTML` or `eval()` is used anywhere. Every external link returned by Google Maps or Search Grounding is validated via `isSafeExternalUrl()`.
- **HTTP Security Headers, Rate Limiting & Payload Caps**: `server.ts` and `vercel.json` enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (on `/api/*` and production builds), `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. Express caps JSON payloads at `16kb`, and sliding-window `RateLimiter` instances plus `AbortController` timeouts protect every route.

---

## 5. Accessibility (WCAG 2.1 AA) & Performance

- **Semantic HTML5 Landmarks**: Structured with `<header>`, `<nav>`, `<main tabIndex={-1}>`, `<section role="region">`, `<article>`, `<aside>`, and `<footer>`, plus a bilingual **Skip to main content** link and synchronized `<html lang="en|hi">`.
- **Assistive Technology Support**: Dynamic telemetry, AI action plans, GRAP advisories, and chat logs use `aria-live="polite"` and `aria-busy` attributes; modals implement `role="dialog"`, `aria-modal="true"`, Escape-key closing, and focus management.
- **Color-Blind Safe & High Contrast**: AQI severity and GRAP stages never rely on hue alone—every color token is paired with explicit bilingual text labels and progressbar ARIA values. Respects `prefers-reduced-motion`, visible `:focus-visible` rings, and `>= 40px` touch targets.
- **Performance & Code Splitting**: Uses `React.memo`, `useMemo`, and `useCallback` across dashboard components, tabular numerals (`tabular-nums`) to eliminate layout jitter, and `React.lazy` + `Suspense` to code-split `SafeZoneExplorer`, `CommunityModal`, and `VayuMitraChat` from the initial bundle.

---

## 6. Automated Testing

The project uses **Vitest** (`npm test` -> `vitest run`) with 3 comprehensive test suites covering utilities and network services:

- **`src/utils/impactCalculator.test.ts`**: Verifies exact CPCB NAQI boundary values (`0`, `50`, `100`, `200`, `300`, `400`, `500`, `>500`), PM10/NO2 sub-index dominance, bilingual severity mapping, Berkeley Earth cigarette equivalence, purifier/indoor exposure multipliers, all commute/indoor/energy swap branches in EN & HI, and negative/`NaN`/`Infinity` guards.
- **`src/utils/security.test.ts`**: Verifies HTML/script/event-handler XSS stripping, empty/null/undefined input handling, strict allowlist validation, `javascript:`/`data:`/`vbscript:` URL blocking, Anti-Leak Shield error redaction, sliding-window rate-limiter throttling & reset, debounce timers, Web Crypto 256-bit AES-GCM non-deterministic encryption, GCM tamper rejection, XOR fallback, and encrypted `localStorage` round-trips & wiping.
- **`src/services/aqiService.test.ts`**: Verifies live Open-Meteo query formatting, in-memory caching, `forceRefresh`, encrypted `localStorage` cache recovery, numeric clamping, malformed JSON / HTTP 503 resilience, network failure fallback, and `AbortController` timeout handling.

### Local Setup & Verification Commands

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional — deterministic fallback runs automatically)
cp .env.example .env

# 3. Start full-stack dev server (port 3000)
npm run dev

# 4. Run automated test suite
npm test

# 5. Run strict TypeScript check (zero errors/warnings)
npm run lint

# 6. Build production bundle
npm run build
```

---

## 7. Assumptions Made

1. **Air Quality Methodology**: Indian National AQI (NAQI) is computed using official CPCB 24-hour linear interpolation breakpoints across PM2.5, PM10, and NO2 from Open-Meteo's current hourly atmospheric readings (`Asia/Kolkata` timezone).
2. **Cigarette Equivalence & Exposure Estimates**: Daily cigarette equivalents follow the Berkeley Earth standard (`22 µg/m³ PM2.5 ≈ 1 cigarette/day`). Indoor PM2.5 multipliers (`0.35` True HEPA, `0.62` DIY HEPA, `0.90` no purifier, adjusted for indoor smoke/dust habits) are evidence-based household averages intended for preventive guidance rather than clinical measurement.
3. **Commute & Cost Benchmarks**: CO2 and INR savings use standard Indian urban benchmarks (~165 g CO2/km petrol/diesel car, ~68 g/km two-wheeler, ~28–32 g/km Metro/EV, 22 working days/month, average urban fuel and transit fares).
4. **Medical Disclaimer**: VayuRaksha AI provides informational environmental health guidance and is not a substitute for emergency medical care; users experiencing acute respiratory distress are advised to consult a physician immediately.
5. **Offline & Keyless Portability**: When `GEMINI_API_KEY` is omitted or external APIs are unreachable (e.g., during automated CI evaluation), deterministic local engines supply complete bilingual guidance, curated safe-zone links, and CPCB/CAQM baseline protocols without errors.
