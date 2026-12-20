import { CURATED_SENTENCES, generateSentenceSequence, getCityById, type CityId } from '@formula-typing/shared';
import { config } from '../config.js';

interface CachedPool {
  sentences: string[];
  expiresAt: number;
}

const cache = new Map<CityId, CachedPool>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function sanitizeAsciiSentence(raw: string): string | null {
  const normalized = raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (normalized.length < 40 || normalized.length > 125) return null;
  if (!/[a-zA-Z]/.test(normalized)) return null;
  return normalized;
}

export async function getRaceSentenceSequence(cityId: CityId, count = 18): Promise<string[]> {
  const cached = cache.get(cityId);
  if (cached && cached.expiresAt > Date.now()) {
    return generateSentenceSequence(cityId, count, cached.sentences);
  }

  if (!config.openRouter.apiKey) {
    return generateSentenceSequence(cityId, count);
  }

  try {
    const city = getCityById(cityId);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const prompt = [
      `Generate 14 original motorsport racing typing sentences themed around ${city.name} (${city.circuitName}).`,
      `Difficulty level: ${city.difficulty} (tier ${city.tier}/7).`,
      city.tier <= 2
        ? 'Use simple, clean English words with basic periods and commas only.'
        : city.tier <= 5
        ? 'Use vivid racing vocabulary with commas, hyphens, and moderate length (60-100 chars).'
        : 'Include fast-paced technical racing terms, numbers, hyphens, and punctuation (70-115 chars).',
      'No official F1 trademarks or real driver names. Output ONLY a JSON array of strings.'
    ].join(' ');

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openRouter.apiKey}`,
        'HTTP-Referer': config.corsOrigin,
        'X-Title': 'FORMULA TYPING'
      },
      body: JSON.stringify({
        model: config.openRouter.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.85,
        max_tokens: 900
      })
    });

    clearTimeout(timeout);
    if (!res.ok) {
      return generateSentenceSequence(cityId, count);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return generateSentenceSequence(cityId, count);
    }

    const parsed = JSON.parse(jsonMatch[0]) as unknown;
    if (!Array.isArray(parsed)) {
      return generateSentenceSequence(cityId, count);
    }

    const sanitized = parsed
      .filter((s): s is string => typeof s === 'string')
      .map(sanitizeAsciiSentence)
      .filter((s): s is string => Boolean(s));

    if (sanitized.length >= 6) {
      const merged = [...sanitized, ...CURATED_SENTENCES[cityId]];
      cache.set(cityId, { sentences: merged, expiresAt: Date.now() + CACHE_TTL_MS });
      return generateSentenceSequence(cityId, count, merged);
    }
  } catch {
    // Silent graceful fallback to curated sentence bank
  }

  return generateSentenceSequence(cityId, count);
}
