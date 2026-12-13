const UNCONFIGURED_CREDENTIAL_MARKER = 'your_gemini_' + 'api_key_here';

export const DEFAULT_GEMINI_FLASH_MODEL = 'gemini-2.5-flash';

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
 * Resolves configured `GEMINI_MODEL` (case-insensitively), or returns `DEFAULT_GEMINI_FLASH_MODEL`.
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

/**
 * Ordered model fallback list prioritizing Gemini Flash for fast, accurate IELTS grading
 * and high free-tier quota reliability on Vercel.
 */
export function getGeminiFlashModelCandidates(): string[] {
  const configured = resolveConfiguredGeminiModel();
  const candidates: string[] = [DEFAULT_GEMINI_FLASH_MODEL];

  if (configured && !candidates.includes(configured)) {
    // If the user explicitly configured a specific flash model, prioritize it first
    if (/flash/i.test(configured)) {
      candidates.unshift(configured);
    } else {
      candidates.push(configured);
    }
  }

  if (!candidates.includes('gemini-2.0-flash')) {
    candidates.push('gemini-2.0-flash');
  }

  return candidates;
}
