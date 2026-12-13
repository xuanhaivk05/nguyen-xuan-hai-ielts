const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';

/**
 * Per Gemini API rules (Dec 2026), `gemini-4-hydrogen` is the fast daily-driver
 * replacement for deprecated `gemini-2.5-flash`, paired with `gemini-3.5-flash-lite`
 * and `gemini-3.8-flash` fallbacks for maximum speed and free-tier reliability.
 */
export const DEFAULT_GEMINI_FLASH_MODEL = 'gemini-4-hydrogen';

function cleanEnvValue(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (!trimmed || trimmed === UNCONFIGURED_CREDENTIAL_MARKER) return null;
  return trimmed;
}

/**
 * Resolves the Gemini API key across common environment variable casings
 * (e.g., `GEMINI_API_KEY`, `Gemini_API_Key` on Linux/Vercel, `GOOGLE_API_KEY`).
 */
export function resolveGeminiApiKey(): string | null {
  const direct =
    cleanEnvValue(process.env.GEMINI_API_KEY) ??
    cleanEnvValue(process.env.Gemini_API_Key) ??
    cleanEnvValue(process.env.GOOGLE_API_KEY) ??
    cleanEnvValue(process.env.GOOGLE_GENAI_API_KEY);

  if (direct) return direct;

  for (const [key, value] of Object.entries(process.env)) {
    if (/^(gemini_api_key|google_api_key|google_genai_api_key)$/i.test(key)) {
      const cleaned = cleanEnvValue(value);
      if (cleaned) return cleaned;
    }
  }

  return null;
}

/**
 * Resolves configured `GEMINI_MODEL` (case-insensitively) if set.
 */
export function resolveConfiguredGeminiModel(): string | null {
  const direct = cleanEnvValue(process.env.GEMINI_MODEL) ?? cleanEnvValue(process.env.Gemini_Model);
  if (direct) return direct;

  for (const [key, value] of Object.entries(process.env)) {
    if (/^gemini_model$/i.test(key)) {
      const cleaned = cleanEnvValue(value);
      if (cleaned) return cleaned;
    }
  }

  return null;
}

function isLegacyDeprecatedModel(model: string): boolean {
  return /^gemini-(1\.|2\.0|2\.5|3-pro-preview)/i.test(model);
}

/**
 * Ordered model fallback list prioritizing current fast Gemini models
 * (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`).
 */
export function getGeminiFlashModelCandidates(): string[] {
  const configured = resolveConfiguredGeminiModel();
  const candidates: string[] = [
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash',
  ];

  if (configured && !isLegacyDeprecatedModel(configured)) {
    const withoutDup = candidates.filter((m) => m !== configured);
    return [configured, ...withoutDup];
  }

  if (configured && !candidates.includes(configured)) {
    candidates.push(configured);
  }

  return candidates;
}

/**
 * Strips any accidental API key substrings from upstream error messages before logging or returning.
 */
export function sanitizeUpstreamErrorMessage(error: unknown, apiKey?: string): string {
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : 'Unknown upstream error';
  let safe = raw.replace(/AIza[A-Za-z0-9_-]+/g, '[REDACTED_KEY]');
  if (apiKey && apiKey.length >= 6) {
    safe = safe.split(apiKey).join('[REDACTED_KEY]');
  }
  return safe.slice(0, 240);
}
