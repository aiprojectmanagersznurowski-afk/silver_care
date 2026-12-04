/**
 * Klient modeli językowych hostowanych w Europejskim Obszarze Gospodarczym (EOG)
 * Zgodność z ADR-009 oraz wymaganiem INFRA-EU-REGION / INFRA-GROQ-TRANSCRIPTION:
 * Klasyfikacja strumieni i generowanie raportu dla bliskich odbywają się w EOG.
 * Brak klucza lub endpoint spoza EOG kończy się odmową — bez zapasowego dostawcy.
 */

import { aiEgressUrl, assertLlmEgress, readVoiceDataMode, type VoiceDataMode } from '@/lib/ai-egress'

export interface EuLlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface EuLlmConfig {
  endpoint: string
  apiKey: string
  model: string
  region: 'EU' | 'US_DEMO_INTERIM'
}

export const CANONICAL_EU_LLM_MODELS = [
  'mistral-large-eu', 'mistral-small-eu', 'gemini-2.5-flash-eu', 'gemini-2.5-pro-eu',
  'gpt-4o-mini-eu', 'gpt-4o-eu', 'claude-3-5-sonnet-eu', 'bielik-11b-v2.3-instruct-eu',
] as const

export type CanonicalEuLlmModelId = (typeof CANONICAL_EU_LLM_MODELS)[number]

export interface EuLlmCompletionWithProvenance {
  text: string
  model: CanonicalEuLlmModelId
  region: 'EU'
}

const EU_LLM_MODEL_ALIASES: Record<string, CanonicalEuLlmModelId> = {
  'mistral-small-latest': 'mistral-small-eu', 'mistral-large-latest': 'mistral-large-eu',
}

/** Mapuje identyfikator modelu dostawcy EOG na kanoniczną białą listę DB lub odrzuca model spoza EOG. */
export function resolveCanonicalEuLlmModelId(rawModel: string): CanonicalEuLlmModelId {
  const normalized = rawModel.trim()
  if ((CANONICAL_EU_LLM_MODELS as readonly string[]).includes(normalized)) {
    return normalized as CanonicalEuLlmModelId
  }
  const aliased = EU_LLM_MODEL_ALIASES[normalized]
  if (aliased) return aliased
  throw new Error('[EU-LLM-MODEL] Model spoza zatwierdzonej białej listy EOG.')
}

export function getEuLlmConfig(): EuLlmConfig {
  // Domyślny dostawca europejski: Mistral AI (Francja / UE) lub dedykowany gateway EU
  const endpoint = process.env.EU_LLM_ENDPOINT || aiEgressUrl('MISTRAL_CHAT')
  const apiKey = process.env.EU_LLM_API_KEY || process.env.MISTRAL_API_KEY || 'mock_eu_llm_key'
  const model = process.env.EU_LLM_MODEL || 'mistral-small-latest'

  return {
    endpoint,
    apiKey,
    model,
    region: 'EU',
  }
}

/**
 * @deprecated Nie decyduje o ruchu sieciowym (SEC-AI-LLM-EGRESS, ADR-024): o tym, dokąd wychodzi
 * żądanie, decyduje wyłącznie dokładna lista AI_EGRESS (assertLlmEgress). Zostaje tylko dla
 * starszych testów; do usunięcia razem z nimi.
 *
 * Sprawdza nazwę hosta, nie cały adres: podciąg w ścieżce lub w parametrach
 * nie może uczynić endpointu „europejskim". Lokalny mock deweloperski jest dozwolony.
 */
export function isEuEndpoint(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.username || url.password) return false
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1') return ['http:', 'https:'].includes(url.protocol)
  if (url.protocol !== 'https:') return false
  return (
    host === 'mistral.ai' ||
    host.endsWith('.mistral.ai') ||
    host.endsWith('.eu') ||
    /(^|\.)(eu-[a-z0-9-]+|europe-[a-z0-9-]+)\./.test(host)
  )
}

/** Tryb danych rzeczywistych: wyłącznie jawne VOICE_DATA_MODE=real. Brak trybu rzuca [AI-EGRESS-MODE]. */
export function isVoiceRealDataPilot(): boolean {
  return readVoiceDataMode() === 'real'
}

/**
 * ADR-015: tymczasowy fallback CLASSIFY/GENERATE na Groq, wyłącznie na czas demo,
 * przed podpisaniem DPA z Groq na te etapy (PROVIDERS.GROQ_DEMO_LLM w
 * integration.contract.mjs). Wymaga jawnej, osobnej od GROQ_API_KEY zmiennej —
 * sama obecność klucza transkrypcji nic nie aktywuje. Wyłącznie dane syntetyczne/
 * demonstracyjne: zakaz użycia z rzeczywistymi danymi podopiecznych do czasu
 * podpisania DPA (operacyjne, nie wymuszone tu technicznie — tak jak zerowa
 * retencja Groq dla TRANSCRIBE w ADR-009 jest przełącznikiem w panelu, nie kodem).
 */
function getDemoGroqFallbackConfig(mode: VoiceDataMode): EuLlmConfig | null {
  if (mode === 'real' || process.env.ALLOW_DEMO_GROQ_FALLBACK !== 'true') return null
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null
  const model = process.env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile'
  return {
    endpoint: aiEgressUrl('GROQ_CHAT'),
    apiKey,
    model,
    region: 'US_DEMO_INTERIM',
  }
}

function assertValidLlmConfig(config: EuLlmConfig, mode: VoiceDataMode): void {
  // Dokładna lista adresów z kontraktu (SEC-AI-LLM-EGRESS) — przed jakimkolwiek żądaniem.
  assertLlmEgress(config.endpoint, mode, config.region === 'EU' ? 'EU' : undefined)
  if (!config.apiKey || config.apiKey === 'mock_eu_llm_key') {
    throw new Error(
      '[EU-LLM-CONFIG] Brak skonfigurowanego klucza API europejskiego modelu LLM (EU_LLM_API_KEY lub MISTRAL_API_KEY). ' +
      'Skonfiguruj zmienną środowiskową w .env.local. Ciche mockowanie i przełączanie na dostawcę spoza EOG są wyłączone.'
    )
  }
}

async function postChatCompletion(
  config: EuLlmConfig,
  model: string,
  messages: EuLlmMessage[],
  temperature: number,
  maxTokens: number
): Promise<Response> {
  return fetch(config.endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(45_000),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
  })
}

async function executeLlmCompletion(
  config: EuLlmConfig,
  mode: VoiceDataMode,
  messages: EuLlmMessage[],
  temperature: number,
  maxTokens: number
): Promise<string> {
  assertValidLlmConfig(config, mode)
  const requestMaxTokens = config.region === 'US_DEMO_INTERIM' ? Math.max(maxTokens, 1500) : maxTokens
  let response = await postChatCompletion(config, config.model, messages, temperature, requestMaxTokens)

  if (!response.ok && config.region === 'US_DEMO_INTERIM' && response.status === 404) {
    for (const altModel of ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b']) {
      if (altModel === config.model) continue
      const retryRes = await postChatCompletion(config, altModel, messages, temperature, requestMaxTokens)
      if (retryRes.ok) {
        response = retryRes
        break
      }
    }
  }

  if (!response.ok) {
    // Bez treści odpowiedzi w komunikacie: może odbijać fragmenty promptu.
    throw new Error(`EU LLM request failed (${config.model}) status: ${response.status}`)
  }
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content
  if (!text || typeof text !== 'string') {
    throw new Error('Pusta odpowiedź z europejskiego modelu LLM')
  }
  return text
}

/** Wywołuje model EOG ze ścisłym provenance białej listy i bez fallbacku demo spoza EOG. */
export async function callEuLlmCompletionWithProvenance(
  messages: EuLlmMessage[],
  temperature: number = 0.1,
  maxTokens: number = 600
): Promise<EuLlmCompletionWithProvenance> {
  const mode = readVoiceDataMode()
  const euConfig = getEuLlmConfig()
  assertValidLlmConfig(euConfig, mode)
  const model = resolveCanonicalEuLlmModelId(euConfig.model)
  const text = await executeLlmCompletion(euConfig, mode, messages, temperature, maxTokens)
  return { text, model, region: 'EU' }
}

export async function callEuLlmCompletion(
  messages: EuLlmMessage[],
  temperature: number = 0.1,
  maxTokens: number = 600
): Promise<string> {
  const mode = readVoiceDataMode()
  const euConfig = getEuLlmConfig()
  assertLlmEgress(euConfig.endpoint, mode, 'EU')
  const hasEuKey = !!euConfig.apiKey && euConfig.apiKey !== 'mock_eu_llm_key'
  let config: EuLlmConfig = euConfig
  if (!hasEuKey) {
    const demo = getDemoGroqFallbackConfig(mode)
    if (demo) {
      config = demo
      console.warn(
        '[EU-LLM-DEMO-FALLBACK] ADR-015: brak klucza EU, użyto Groq w trybie demo ' +
        '(ALLOW_DEMO_GROQ_FALLBACK=true). Wyłącznie dane syntetyczne — nie używać z prawdziwymi podopiecznymi.'
      )
    }
  }
  return executeLlmCompletion(config, mode, messages, temperature, maxTokens)
}
