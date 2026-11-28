import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  RateLimiter,
  isSafeExternalUrl,
  redactSensitiveError,
  sanitizeNumber,
  sanitizeText,
  validateHouseholdProfile,
} from './src/utils/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const GEMINI_MODEL = 'gemini-2.5-flash';

const ipRateLimiters = new Map<string, RateLimiter>();

function getClientLimiter(ip: string): RateLimiter {
  const existing = ipRateLimiters.get(ip);
  if (existing) {
    return existing;
  }
  const created = new RateLimiter(24, 60_000);
  if (ipRateLimiters.size > 500) {
    ipRateLimiters.clear();
  }
  ipRateLimiters.set(ip, created);
  return created;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const adviceResponseSchema = {
  type: Type.OBJECT,
  properties: {
    healthAlert: {
      type: Type.OBJECT,
      properties: {
        riskLevelLabel: { type: Type.STRING },
        headline: { type: Type.STRING },
        urgentPrecautions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        safeWindowAdvice: { type: Type.STRING },
      },
      required: ['riskLevelLabel', 'headline', 'urgentPrecautions', 'safeWindowAdvice'],
    },
    routineSwaps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          currentHabit: { type: Type.STRING },
          proposedSwap: { type: Type.STRING },
          co2SavedGramsPerDay: { type: Type.NUMBER },
          pm25AvoidedUgPerM3: { type: Type.NUMBER },
          monthlyMoneySavedInr: { type: Type.NUMBER },
          impactNote: { type: Type.STRING },
        },
        required: [
          'title',
          'currentHabit',
          'proposedSwap',
          'co2SavedGramsPerDay',
          'pm25AvoidedUgPerM3',
          'monthlyMoneySavedInr',
          'impactNote',
        ],
      },
    },
    indoorHacks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          actionSteps: { type: Type.STRING },
          costEstimate: { type: Type.STRING },
          whyItWorks: { type: Type.STRING },
        },
        required: ['title', 'actionSteps', 'costEstimate', 'whyItWorks'],
      },
    },
    impactExplainers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          choiceTitle: { type: Type.STRING },
          lungHealthEffect: { type: Type.STRING },
          neighborhoodEmissionEffect: { type: Type.STRING },
        },
        required: ['choiceTitle', 'lungHealthEffect', 'neighborhoodEmissionEffect'],
      },
    },
    rwaActionKit: {
      type: Type.OBJECT,
      properties: {
        societyHeading: { type: Type.STRING },
        whatsappNoticeEn: { type: Type.STRING },
        whatsappNoticeHi: { type: Type.STRING },
        actionChecklist: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['societyHeading', 'whatsappNoticeEn', 'whatsappNoticeHi', 'actionChecklist'],
    },
  },
  required: [
    'healthAlert',
    'routineSwaps',
    'indoorHacks',
    'impactExplainers',
    'rwaActionKit',
  ],
};

interface RawGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
  maps?: {
    uri?: string;
    title?: string;
    placeAnswerSources?: {
      reviewSnippets?: Array<{
        content?: string;
        text?: string;
      }>;
    };
  };
}

function classifyPlaceCategory(title: string): 'park' | 'metro' | 'shelter' {
  const lower = title.toLowerCase();
  if (lower.includes('metro') || lower.includes('station') || lower.includes('rapid')) {
    return 'metro';
  }
  if (
    lower.includes('park') ||
    lower.includes('garden') ||
    lower.includes('biodiversity') ||
    lower.includes('forest') ||
    lower.includes('van') ||
    lower.includes('udyan')
  ) {
    return 'park';
  }
  return 'shelter';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '48kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // 1. Structured 5-Card Action Plan Endpoint
  app.post('/api/advice', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limiter = getClientLimiter(clientIp);
    if (!limiter.recordCall()) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please retry shortly.',
        retryAfterMs: limiter.getRetryAfterMs(),
      });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI advisory service is currently using local calculation mode.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const profile = validateHouseholdProfile(body.profile);
    const language = body.language === 'hi' ? 'hi' : 'en';
    const readingObj = (body.reading ?? {}) as Record<string, unknown>;

    const pm25 = sanitizeNumber(readingObj.pm25, 0, 1200, 180);
    const pm10 = sanitizeNumber(readingObj.pm10, 0, 1800, 290);
    const no2 = sanitizeNumber(readingObj.no2, 0, 800, 65);
    const indianAqi = sanitizeNumber(readingObj.indianAqi, 0, 500, 320);
    const cityName =
      sanitizeText(language === 'hi' ? readingObj.cityNameHi : readingObj.cityNameEn, 80) ||
      profile.cityId;

    const baselineObj = (body.baselineMetrics ?? {}) as Record<string, unknown>;
    const cigarettes = sanitizeNumber(
      baselineObj.cigarettesEquivalent,
      0,
      60,
      Math.round((pm25 / 22) * 10) / 10
    );

    const promptText = `
Generate a hyper-local, medically grounded Indian winter smog action plan for this household:
- City / Station: ${cityName}
- Live Air Quality: Indian NAQI ${indianAqi}, PM2.5 ${pm25} ug/m3, PM10 ${pm10} ug/m3, NO2 ${no2} ug/m3
- Cigarette Equivalent: ${cigarettes} cigarettes/day
- Vulnerable Household Members: ${profile.vulnerableGroups.length > 0 ? profile.vulnerableGroups.join(', ') : 'General healthy adults'}
- Air Purifier Status: ${profile.purifierStatus}
- Daily Commute: ${profile.commuteMode}, ${profile.dailyCommuteKm} km/day round-trip
- Indoor Habits: ${profile.indoorHabits.length > 0 ? profile.indoorHabits.join(', ') : 'None flagged'}
- Energy & Waste Habits: ${profile.energyWasteHabits.length > 0 ? profile.energyWasteHabits.join(', ') : 'None flagged'}
- Housing Society / RWA Name: ${profile.societyName || `${cityName} Residents Welfare Association`}

Requirements:
1. Primary response language MUST be: ${language === 'hi' ? 'Simple, natural everyday Hindi (Devanagari script) suitable for Indian families' : 'Clear, concise English tailored to Indian urban households'}.
2. Provide 3–4 urgent precautions tailored specifically to the vulnerable members listed.
3. Provide exactly 3 concrete low-emission routine swaps with realistic numeric co2SavedGramsPerDay, pm25AvoidedUgPerM3, and monthlyMoneySavedInr (in Indian Rupees).
4. Provide 3–4 zero-cost or budget indoor air quality hacks tailored to their purifier status (include wet mopping vs dry sweeping, exhaust fan timing, damp towel door sealing, and NASA-recommended indoor plants like Areca Palm / Snake Plant).
5. Provide 3 direct cause-and-effect science explainers linking each choice to lung inflammation reduction and neighborhood emission cuts.
6. In rwaActionKit, ALWAYS write BOTH whatsappNoticeEn (in English) AND whatsappNoticeHi (in natural Hindi Devanagari) as ready-to-paste WhatsApp circulars for the RWA to stop leaf/waste burning and launch carpooling.
`;

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: promptText,
        config: {
          systemInstruction:
            'You are VayuRaksha AI, an Indian environmental health specialist and urban air quality advisor. Return strictly valid JSON adhering to the provided schema. Never include HTML tags or markdown code fences.',
          responseMimeType: 'application/json',
          responseSchema: adviceResponseSchema,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Upstream service returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ advice: parsed });
    } catch (error) {
      res.status(502).json({
        error: redactSensitiveError(error, 'Unable to generate live AI advisory right now.'),
      });
    }
  });

  // 2. Google Maps Grounding: AQI Hotspots & Nearby Clean-Air Parks, Metro Stations & Shelters
  app.post('/api/maps-safe-zones', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limiter = getClientLimiter(clientIp);
    if (!limiter.recordCall()) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Maps grounding is unavailable; showing verified safe-zone directory.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const cityName = sanitizeText(body.cityName, 80) || 'New Delhi';
    const latitude = sanitizeNumber(body.latitude, 6, 38, 28.6139);
    const longitude = sanitizeNumber(body.longitude, 68, 98, 77.209);
    const language = body.language === 'hi' ? 'hi' : 'en';
    const currentAqi = sanitizeNumber(body.indianAqi, 0, 500, 320);

    const prompt =
      language === 'hi'
        ? `${cityName} (वर्तमान AQI ${currentAqi}) के आसपास 3 प्रमुख स्वच्छ-हवा वाले बड़े पार्क/जैव विविधता पार्क, 3 नजदीकी मेट्रो स्टेशन (कम-उत्सर्जन यात्रा के लिए) और 2 एयर-कंडीशन्ड इनडोर पब्लिक शेल्टर/पुस्तकालय/अस्पताल बताएं। संक्षिप्त और व्यावहारिक हिंदी में लिखें।`
        : `Near ${cityName} (current Indian AQI ${currentAqi}), identify 3 major green lungs/biodiversity parks (for midday low-inversion visits), 3 nearby Metro stations for low-emission commuting, and 2 public indoor air-conditioned shelters/hospitals/libraries for acute smog relief. Keep guidance concise and practical.`;

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude,
                longitude,
              },
            },
          },
        },
      });

      const summaryText = sanitizeText(response.text ?? '', 1200);
      const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
        []) as RawGroundingChunk[];

      const seenUris = new Set<string>();
      const places = rawChunks
        .filter((chunk) => Boolean(chunk.maps?.uri && isSafeExternalUrl(chunk.maps.uri)))
        .map((chunk, idx) => {
          const uri = chunk.maps?.uri?.trim() ?? '';
          const title = sanitizeText(chunk.maps?.title, 100) || `${cityName} Safe Zone ${idx + 1}`;
          const snippets = (chunk.maps?.placeAnswerSources?.reviewSnippets ?? [])
            .map((s) => sanitizeText(s.content ?? s.text, 180))
            .filter(Boolean)
            .slice(0, 2);

          return {
            id: `gmaps-${idx + 1}`,
            title,
            uri,
            category: classifyPlaceCategory(title),
            note: snippets[0] || (language === 'hi' ? 'Google Maps द्वारा सत्यापित स्थान' : 'Verified place via Google Maps Grounding'),
            reviewSnippets: snippets,
          };
        })
        .filter((place) => {
          if (seenUris.has(place.uri)) {
            return false;
          }
          seenUris.add(place.uri);
          return true;
        })
        .slice(0, 9);

      res.json({
        summaryText,
        places,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(502).json({
        error: redactSensitiveError(error, 'Unable to load Google Maps grounding data right now.'),
      });
    }
  });

  // 3. Google Search Grounding: Live Smog & GRAP Advisory Feed
  app.post('/api/grap-feed', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limiter = getClientLimiter(clientIp);
    if (!limiter.recordCall()) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Search grounding is unavailable; showing CPCB/CAQM baseline guidance.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const cityName = sanitizeText(body.cityName, 80) || 'Delhi NCR';
    const language = body.language === 'hi' ? 'hi' : 'en';
    const currentAqi = sanitizeNumber(body.indianAqi, 0, 500, 320);

    const prompt =
      language === 'hi'
        ? `${cityName} और दिल्ली-एनसीआर में आज के नवीनतम वायु प्रदूषण अपडेट, CAQM GRAP (Graded Response Action Plan) प्रतिबंध, स्कूलों की छुट्टी या हाइब्रिड क्लास के आदेश, और हवा की गति/मौसम पूर्वानुमान का संक्षिप्त सारांश 3-4 स्पष्ट बिंदुओं में सरल हिंदी में दें। वर्तमान AQI लगभग ${currentAqi} है।`
        : `Provide a concise, factual 4-bullet update for ${cityName} covering: (1) Latest CAQM GRAP (Graded Response Action Plan) stage and vehicle/construction restrictions, (2) Any school closures, timing changes, or hybrid class advisories, (3) Current wind speed and smog dispersion forecast from IMD/SAFAR. Keep it factual and brief.`;

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const summaryText = sanitizeText(response.text ?? '', 1400);
      const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
        []) as RawGroundingChunk[];

      const seen = new Set<string>();
      const sources = rawChunks
        .filter((chunk) => Boolean(chunk.web?.uri && isSafeExternalUrl(chunk.web.uri)))
        .map((chunk) => ({
          title: sanitizeText(chunk.web?.title, 100) || 'Verified News Source',
          uri: chunk.web?.uri?.trim() ?? '',
        }))
        .filter((src) => {
          if (seen.has(src.uri)) {
            return false;
          }
          seen.add(src.uri);
          return true;
        })
        .slice(0, 6);

      res.json({
        summaryText,
        sources,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(502).json({
        error: redactSensitiveError(error, 'Unable to load live search advisories right now.'),
      });
    }
  });

  // 4. Context-Aware "VayuMitra" Chatbot Endpoint (gemini-2.5-flash)
  app.post('/api/chat', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limiter = getClientLimiter(clientIp);
    if (!limiter.recordCall()) {
      res.status(429).json({ error: 'Too many messages. Please wait a few seconds.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: 'Chat assistant is running in offline mode.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const message = sanitizeText(body.message, 500);
    if (!message) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const profile = validateHouseholdProfile(body.profile);
    const language = body.language === 'hi' ? 'hi' : 'en';
    const readingObj = (body.reading ?? {}) as Record<string, unknown>;
    const cityName =
      sanitizeText(language === 'hi' ? readingObj.cityNameHi : readingObj.cityNameEn, 80) ||
      profile.cityId;
    const indianAqi = sanitizeNumber(readingObj.indianAqi, 0, 500, 320);
    const pm25 = sanitizeNumber(readingObj.pm25, 0, 1200, 180);
    const pm10 = sanitizeNumber(readingObj.pm10, 0, 1800, 290);
    const no2 = sanitizeNumber(readingObj.no2, 0, 800, 65);

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const formattedHistory = rawHistory
      .map((entry) => {
        if (!entry || typeof entry !== 'object') {
          return null;
        }
        const item = entry as { role?: unknown; text?: unknown };
        const role = item.role === 'assistant' ? 'VayuMitra' : 'User';
        const text = sanitizeText(item.text, 360);
        return text ? `${role}: ${text}` : null;
      })
      .filter(Boolean)
      .join('\n');

    const systemInstruction = `You are VayuMitra, a compassionate, science-backed Indian air quality and winter smog advisor inside VayuRaksha AI.
Always tailor your answer directly to the household's live context below:
- Location: ${cityName}
- Live Telemetry: Indian NAQI ${indianAqi}, PM2.5 ${pm25} µg/m³, PM10 ${pm10} µg/m³, NO2 ${no2} µg/m³
- Vulnerable Members: ${profile.vulnerableGroups.length > 0 ? profile.vulnerableGroups.join(', ') : 'None specified'}
- Air Purifier Status: ${profile.purifierStatus}
- Commute: ${profile.commuteMode} (${profile.dailyCommuteKm} km/day)
- Indoor Habits: ${profile.indoorHabits.join(', ') || 'None flagged'}
- Neighborhood Factors: ${profile.energyWasteHabits.join(', ') || 'None flagged'}

Rules:
- Reply in ${language === 'hi' ? 'simple, warm, natural Hindi (Devanagari)' : 'clear, concise English'}.
- Keep replies practical, accurate, under 140 words, and free of HTML or markdown code blocks.
- For acute breathing emergencies, advise consulting a physician immediately.`;

    const contents = formattedHistory
      ? `Recent conversation:\n${formattedHistory}\n\nUser question: ${message}`
      : message;

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction,
        },
      });

      const reply = sanitizeText(response.text ?? '', 1200);
      if (!reply) {
        res.status(502).json({ error: 'Unable to compose a response right now.' });
        return;
      }

      res.json({
        reply,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(502).json({
        error: redactSensitiveError(error, 'VayuMitra is temporarily busy. Please try again.'),
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VayuRaksha AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VayuRaksha AI server:', redactSensitiveError(err));
  process.exit(1);
});
