import { PLATFORM_AI_CONFIG } from '@silvercare/contracts/src/generated/integration'
import { createAdminClient } from '@/lib/supabase/admin'

export type SttProvider = (typeof PLATFORM_AI_CONFIG.sttProviders)[number]
export type RedactionProvider = (typeof PLATFORM_AI_CONFIG.redactionProviders)[number]
export type LlmProvider = (typeof PLATFORM_AI_CONFIG.llmProviders)[number]
export type SttFallbackProvider = (typeof PLATFORM_AI_CONFIG.sttFallbackProviders)[number]
export type LlmFallbackProvider = (typeof PLATFORM_AI_CONFIG.llmFallbackProviders)[number]

export interface PlatformAiConfigInput {
  sttProvider: SttProvider
  redactionProvider: RedactionProvider
  llmProvider: LlmProvider
  autoFallbackEnabled: boolean
  sttFallbackProvider: SttFallbackProvider | null
  llmFallbackProvider: LlmFallbackProvider | null
}

export interface PlatformAiConfigRecord extends PlatformAiConfigInput {
  updatedBy: string | null
  updatedAt: string | null
}

export interface PlatformAiEnvDiagnostics {
  voicePrivateSttUrl: boolean
  voicePrivateRedactUrl: boolean
  voicePrivateLlmUrl: boolean
  voicePrivateSttToken: boolean
  mistralApiKey: boolean
  groqApiKey: boolean
  groqDemoAllowed: boolean
  voiceRealDataPilot: boolean
}

export interface PrivateVpsHealthStatus {
  ok: boolean
  status: number | null
  latencyMs: number
  error?: string
}

type DbConfigQueryClient = {
  from: (table: string) => unknown
}

type RawPlatformAiRow = {
  stt_provider?: unknown
  redaction_provider?: unknown
  llm_provider?: unknown
  auto_fallback_enabled?: unknown
  stt_fallback_provider?: unknown
  llm_fallback_provider?: unknown
  updated_by?: unknown
  updated_at?: unknown
}

const DISALLOWED_PRIVATE_VPS_SUFFIXES = ['.groq.com', '.openai.com', '.anthropic.com'] as const
let testOverride: Partial<PlatformAiConfigInput> | null = null

export function isVoiceRealDataPilotEnv(): boolean {
  return process.env.VOICE_REAL_DATA_PILOT === 'true'
}

export function isGroqDemoAllowedByEnv(): boolean {
  return !isVoiceRealDataPilotEnv() && process.env.ALLOW_DEMO_GROQ_FALLBACK === 'true'
}

export function setPlatformAiConfigTestOverride(override: Partial<PlatformAiConfigInput> | null): void {
  testOverride = override
}

export function getDefaultPlatformAiConfig(): PlatformAiConfigRecord {
  const defaults = PLATFORM_AI_CONFIG.defaults
  return {
    sttProvider: defaults.sttProvider,
    redactionProvider: defaults.redactionProvider,
    llmProvider: defaults.llmProvider,
    autoFallbackEnabled: defaults.autoFallbackEnabled,
    sttFallbackProvider: defaults.sttFallbackProvider,
    llmFallbackProvider: defaults.llmFallbackProvider,
    updatedBy: null,
    updatedAt: null,
  }
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

export function getTrustedPrivateVpsOrigin(): string | null {
  const raw = process.env.VOICE_PRIVATE_LLM_URL || process.env.VOICE_PRIVATE_STT_URL
  if (!raw || !URL.canParse(raw)) return null
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null
  const host = url.hostname.toLowerCase()
  if (host === 'api.groq.com' || DISALLOWED_PRIVATE_VPS_SUFFIXES.some((s) => host.endsWith(s))) return null
  return url.origin
}

export function validatePlatformAiConfigInput(
  input: PlatformAiConfigInput,
): { valid: boolean; error?: string; code?: string } {
  if (
    !isOneOf(PLATFORM_AI_CONFIG.sttProviders, input.sttProvider)
    || !isOneOf(PLATFORM_AI_CONFIG.redactionProviders, input.redactionProvider)
    || !isOneOf(PLATFORM_AI_CONFIG.llmProviders, input.llmProvider)
    || typeof input.autoFallbackEnabled !== 'boolean'
  ) {
    return { valid: false, code: 'PLATFORM_AI_CONFIG_INVALID', error: 'Nieprawidłowy wybór dostawcy AI.' }
  }
  if (input.sttFallbackProvider !== null && !isOneOf(PLATFORM_AI_CONFIG.sttFallbackProviders, input.sttFallbackProvider)) {
    return { valid: false, code: 'PLATFORM_AI_CONFIG_INVALID', error: 'Nieobsługiwany zapasowy dostawca STT.' }
  }
  if (input.llmFallbackProvider !== null && !isOneOf(PLATFORM_AI_CONFIG.llmFallbackProviders, input.llmFallbackProvider)) {
    return { valid: false, code: 'PLATFORM_AI_CONFIG_INVALID', error: 'Nieobsługiwany zapasowy dostawca LLM.' }
  }
  if (
    (input.sttFallbackProvider !== null && input.sttFallbackProvider === input.sttProvider)
    || (input.llmFallbackProvider !== null && input.llmFallbackProvider === input.llmProvider)
  ) {
    return {
      valid: false,
      code: 'PLATFORM_AI_CONFIG_INVALID',
      error: 'Dostawca zapasowy musi różnić się od dostawcy głównego.',
    }
  }
  if (
    (input.llmProvider === 'groq_demo' || input.llmFallbackProvider === 'groq_demo')
    && !isGroqDemoAllowedByEnv()
  ) {
    return {
      valid: false,
      code: 'GROQ_DEMO_FORBIDDEN',
      error: 'Tryb Groq Demo (ADR-015) jest zablokowany na serwerze (wymaga ALLOW_DEMO_GROQ_FALLBACK=true i braku VOICE_REAL_DATA_PILOT=true).',
    }
  }
  return { valid: true }
}

function mapRowToConfig(row: RawPlatformAiRow | null | undefined): PlatformAiConfigRecord {
  const base = getDefaultPlatformAiConfig()
  if (!row) return base
  return {
    sttProvider: isOneOf(PLATFORM_AI_CONFIG.sttProviders, row.stt_provider) ? row.stt_provider : base.sttProvider,
    redactionProvider: isOneOf(PLATFORM_AI_CONFIG.redactionProviders, row.redaction_provider)
      ? row.redaction_provider
      : base.redactionProvider,
    llmProvider: isOneOf(PLATFORM_AI_CONFIG.llmProviders, row.llm_provider) ? row.llm_provider : base.llmProvider,
    autoFallbackEnabled: typeof row.auto_fallback_enabled === 'boolean' ? row.auto_fallback_enabled : base.autoFallbackEnabled,
    sttFallbackProvider: isOneOf(PLATFORM_AI_CONFIG.sttFallbackProviders, row.stt_fallback_provider)
      ? row.stt_fallback_provider
      : null,
    llmFallbackProvider: isOneOf(PLATFORM_AI_CONFIG.llmFallbackProviders, row.llm_fallback_provider)
      ? row.llm_fallback_provider
      : null,
    updatedBy: typeof row.updated_by === 'string' ? row.updated_by : null,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
  }
}

export async function getPlatformAiConfig(adminClientOverride?: DbConfigQueryClient): Promise<PlatformAiConfigRecord> {
  const defaults = getDefaultPlatformAiConfig()
  if (testOverride && !adminClientOverride) {
    return { ...defaults, ...testOverride }
  }
  if (!adminClientOverride && process.env.VITEST && !process.env.TEST_DB) {
    return defaults
  }
  try {
    const hasAdminEnv = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL),
    )
    if (!adminClientOverride && !hasAdminEnv) return defaults
    const client = adminClientOverride ?? createAdminClient()
    const table = client.from(PLATFORM_AI_CONFIG.resource) as {
      select: (cols: string) => {
        eq: (col: string, val: boolean) => {
          maybeSingle: () => Promise<{ data: RawPlatformAiRow | null; error: unknown }>
        }
      }
    }
    const { data, error } = await table.select('*').eq('id', true).maybeSingle()
    if (error || !data) return defaults
    return mapRowToConfig(data)
  } catch {
    return defaults
  }
}

export function getPlatformAiDiagnostics(): PlatformAiEnvDiagnostics {
  const hasHttpsUrl = (val: string | undefined) =>
    Boolean(val && URL.canParse(val) && new URL(val).protocol === 'https:')
  const hasKey = (val: string | undefined) => Boolean(val && val.trim().length > 0 && val !== 'mock_eu_llm_key')
  return {
    voicePrivateSttUrl: hasHttpsUrl(process.env.VOICE_PRIVATE_STT_URL),
    voicePrivateRedactUrl: hasHttpsUrl(process.env.VOICE_PRIVATE_REDACT_URL),
    voicePrivateLlmUrl: hasHttpsUrl(process.env.VOICE_PRIVATE_LLM_URL) || Boolean(getTrustedPrivateVpsOrigin()),
    voicePrivateSttToken: hasKey(process.env.VOICE_PRIVATE_STT_TOKEN),
    mistralApiKey: hasKey(process.env.MISTRAL_API_KEY) || hasKey(process.env.EU_LLM_API_KEY),
    groqApiKey: hasKey(process.env.GROQ_API_KEY),
    groqDemoAllowed: isGroqDemoAllowedByEnv(),
    voiceRealDataPilot: isVoiceRealDataPilotEnv(),
  }
}

export async function checkPrivateVpsHealth(fetcher: typeof fetch = fetch): Promise<PrivateVpsHealthStatus> {
  const origin = getTrustedPrivateVpsOrigin()
  if (!origin) {
    return {
      ok: false,
      status: null,
      latencyMs: 0,
      error: 'Brak skonfigurowanego adresu HTTPS prywatnego VPS (VOICE_PRIVATE_STT_URL lub VOICE_PRIVATE_LLM_URL).',
    }
  }
  const started = Date.now()
  try {
    const response = await fetcher(new URL('/health', origin), {
      method: 'GET',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    })
    const latencyMs = Math.max(0, Date.now() - started)
    return {
      ok: response.ok,
      status: response.status,
      latencyMs,
      error: response.ok ? undefined : `Serwer VPS zwrócił status HTTP ${response.status}.`,
    }
  } catch {
    return {
      ok: false,
      status: null,
      latencyMs: Math.max(0, Date.now() - started),
      error: 'Nie udało się połączyć z prywatnym serwerem VPS w zadanym czasie.',
    }
  }
}
