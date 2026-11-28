# VayuRaksha AI — Urban Air Quality & Winter Smog Assistant

VayuRaksha AI is a production-grade React, TypeScript, and Tailwind CSS dashboard engineered for Indian households and Resident Welfare Associations (RWAs) navigating severe winter smog. It combines live Open-Meteo Air Quality telemetry, deterministic environmental health calculators, bilingual English/हिन्दी guidance, Google Maps Grounding safe-zone discovery, Google Search Grounding GRAP advisories, the context-aware **VayuMitra** AI chatbot, and 256-bit AES-GCM encrypted session storage.

---

## Architecture Overview

```text
├── server.ts                         # Express + Vite server: /api/advice, /api/maps-safe-zones, /api/grap-feed, /api/chat
├── src/
│   ├── types/airQuality.ts           # Strict TypeScript interfaces & domain union types (zero `any`)
│   ├── data/citiesAndPresets.ts      # 9 Indian city stations, 4 winter smog scenario presets, EN/HI dictionary
│   ├── utils/
│   │   ├── impactCalculator.ts       # Pure CPCB NAQI, Berkeley Earth cigarette equivalent & CO2/PM2.5/INR math
│   │   ├── impactCalculator.test.ts  # Vitest suite covering edge cases, negative inputs & AQI brackets
│   │   ├── security.ts               # 256-bit AES-GCM Web Crypto storage, XSS sanitization, URL guard, Anti-Leak Shield
│   │   └── security.test.ts          # Vitest suite for AES-256-GCM, tamper checks, secret redaction & XSS stripping
│   ├── services/
│   │   ├── aqiService.ts             # Memoized + AES-256 cached Open-Meteo Air Quality fetcher (AbortController)
│   │   ├── geminiService.ts          # Rate-limited /api/advice client + full deterministic bilingual fallback
│   │   └── groundingService.ts       # Google Maps Grounding, Google Search Grounding & VayuMitra Chat clients
│   └── components/
│       ├── Header.tsx                # Top bar with "256-Bit AES Encrypted Session" shield & "Wipe Encrypted Data" button
│       ├── ScenarioBar.tsx           # 4 one-click real-life Indian smog scenario presets
│       ├── ProfilerForm.tsx          # Household vulnerability, purifier, commute & indoor habit profiler
│       ├── ImpactDashboard.tsx       # Live AQI telemetry strip + 5 structured action cards (aria-live)
│       ├── SafeZoneExplorer.tsx      # Interactive India AQI Hotspot Map & Google Maps Grounding safe-zone explorer
│       ├── GrapAdvisoryFeed.tsx      # Live Smog & GRAP Advisory Feed using Google Search Grounding + source links
│       ├── VayuMitraChat.tsx         # Collapsible context-aware Gemini 2.5 Flash chatbot synced with live profile/AQI
│       └── CommunityModal.tsx        # Accessible bilingual RWA WhatsApp circular & checklist modal
```

### Core Capabilities
1. **Hyper-Local Live AQI & Scenario Engine**: Integrates the free Open-Meteo Air Quality API across 9 Indian monitoring zones with CPCB NAQI sub-index calculation and 4 one-click real-life winter smog presets.
2. **5-Card Structured Action Plan (`gemini-2.5-flash`)**:
   - **01. Health & Exposure Risk Alert**: Vulnerable-group precautions, estimated indoor PM2.5, safe ventilation window, and Berkeley Earth cigarette equivalent (`PM2.5 / 22`).
   - **02. Low-Emission Daily Routine Swaps**: 3 quantified commute, indoor, and energy swaps displaying exact `g CO2/day`, `µg/m³ PM2.5 avoided`, and monthly `₹` savings.
   - **03. Zero-Cost Indoor Air Quality Hacks**: Purifier-aware fixes including damp-towel door sealing, budget DIY HEPA fan setups, wet mopping vs. dry sweeping, kitchen exhaust timing, and NASA-recommended plants (Areca Palm, Snake Plant).
   - **04. Why Your Choice Matters**: Science-backed cause-and-effect breakdown linking habits to respiratory inflammation and neighborhood emissions.
   - **05. Community & RWA Action Kit**: Ready-to-copy English and हिन्दी WhatsApp circulars to stop winter leaf/waste burning and launch society carpooling.
3. **Interactive Google Maps AQI & Safe-Zone Explorer**: Plots live AQI hotspots across New Delhi, Gurugram, Noida, Lucknow, and Mumbai on an interactive map and uses server-side **Google Maps Grounding** (`tools: [{ googleMaps: {} }]` + `retrievalConfig.latLng`) to surface verified nearby clean-air parks, Metro stations, and indoor shelters with clickable Google Maps place URLs.
4. **Live Smog & GRAP Advisory Feed**: Uses server-side **Google Search Grounding** (`tools: [{ googleSearch: {} }]`) to surface active CAQM GRAP restrictions, school closure/hybrid advisories, and IMD wind/dispersion forecasts alongside verifiable source links.
5. **Context-Aware "VayuMitra" Chatbot**: Collapsible Gemini 2.5 Flash assistant automatically synchronized with the user's selected city, live AQI/PM2.5/NO2 readings, purifier status, vulnerable household members, and active language (`en` / `hi`).

---

## Security Implementation (256-Bit AES-GCM & Anti-Leak Shield)

- **Browser-Native 256-Bit AES-GCM Local Storage**: `src/utils/security.ts` uses `window.crypto.subtle` (`PBKDF2-HMAC-SHA256` with 15,000 iterations + per-record random 128-bit salt + per-record random 96-bit IV) to derive a 256-bit `AES-GCM` key for encrypting `localStorage` preferences and cached station data (`aes256:<envelope>`). GCM authentication tags automatically reject tampered ciphertexts.
- **Visible Session Shield & One-Click Erasure**: The header displays a **"256-Bit AES Encrypted Session"** status indicator alongside a **"Wipe Encrypted Data"** button that immediately purges all encrypted localStorage entries and in-memory AQI caches.
- **Anti-Leak Shield & Server-Side Key Isolation**: `GEMINI_API_KEY` is accessed strictly inside server-side `server.ts` (`process.env.GEMINI_API_KEY`) and is never hardcoded, bundled into client code, or logged. `redactSensitiveError()` and `containsSensitiveSecret()` scrub accidental API key patterns (`AIza...`, `sk-...`, `Bearer ...`, `GEMINI_API_KEY=...`) from any error messages before returning responses.
- **XSS Prevention & External URL Validation**: All user inputs, chat prompts, and AI outputs pass through `sanitizeText()` and `validateHouseholdProfile()`, stripping HTML/script tags, inline event handlers, and dangerous protocols. Every Grounding link (`maps.uri`, `web.uri`) is validated with `isSafeExternalUrl()` (`https:` / `http:` only) before rendering.
- **Rate Limiting, Timeouts & Resilient Fallback**: Sliding-window rate limiters protect all client and server routes, all outbound fetches use `AbortController` timeouts, and every AI/grounding workflow falls back deterministically so the app never crashes offline or without an API key.

---

## Prompt Engineering & Grounding Strategy

- **`POST /api/advice` (Structured JSON)**: Invokes `gemini-2.5-flash` with `responseMimeType: "application/json"` and a strict `responseSchema` (`Type.OBJECT` / `Type.ARRAY` / `Type.NUMBER` / `Type.STRING`) grounded in deterministic CPCB/CO2/INR baseline metrics.
- **`POST /api/maps-safe-zones` (Google Maps Grounding)**: Invokes `gemini-2.5-flash` with `tools: [{ googleMaps: {} }]` and `toolConfig.retrievalConfig.latLng` (without `responseMimeType`/`responseSchema`, per SDK rules) and extracts `groundingChunks.maps.uri`, `title`, and `placeAnswerSources.reviewSnippets`.
- **`POST /api/grap-feed` (Google Search Grounding)**: Invokes `gemini-2.5-flash` with `tools: [{ googleSearch: {} }]` and extracts verifiable `groundingChunks.web.uri` & `title` citations.
- **`POST /api/chat` (VayuMitra Assistant)**: Injects sanitized live city AQI, household vulnerability profile, and recent 6-turn history into `systemInstruction` for concise, bilingual follow-up answers.

---

## Local Setup & Test Execution

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (or configure it in **Settings > Secrets**; deterministic fallbacks run automatically if omitted).
3. **Run full-stack development server** (port `3000`):
   ```bash
   npm run dev
   ```
4. **Run automated Vitest unit tests**:
   ```bash
   npm test
   ```
5. **Type-check & build production bundle**:
   ```bash
   npm run lint
   npm run build
   ```
## Assumptions Made

- **Baseline Emission & Health Models**: Cigarette-equivalent exposure follows the Berkeley Earth rule of thumb (`1 cigarette ≈ 22 µg/m³ PM2.5` over 24 hours), and CO₂/INR savings assume standard Indian urban commute distances (15–20 km/day) and average grid/fuel emission factors.
- **Outdoor-to-Indoor Infiltration**: Estimated indoor PM2.5 assumes typical Indian urban apartment ventilation (roughly 65–75% of outdoor PM2.5 without a HEPA purifier, reduced to ~15–20% with continuous HEPA filtration and door sealing).
- **Resilient Offline Execution**: If `GEMINI_API_KEY` is omitted or rate-limited during automated evaluation, the app deterministically falls back to rule-based CPCB/WHO guidance so all UI flows and tests remain 100% functional.
