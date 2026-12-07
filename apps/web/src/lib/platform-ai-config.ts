import { PLATFORM_AI_CONFIG } from '@silvercare/contracts/src/generated/integration'
import { createAdminClient } from '@/lib/supabase/admin'

export type SttProvider = (typeof PLATFORM_AI_CONFIG.sttProviders)[number]

export interface PlatformAiConfigInput {
  sttProvider: SttProvider
  autoFallbackEnabled: boolean
}

export interface PlatformAiConfigRecord extends PlatformAiConfigInput {
  updatedBy: string | null
  updatedAt: string | null
}

export interface PlatformAiEnvDiagnostics {
  voicePrivateSttUrl: boolean
  voicePrivateRedactUrl: boolean
  voicePrivateSttToken: boolean
  groqApiKey: boolean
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
  auto_fallback_enabled?: unknown
  updated_by?: unknown
  updated_at?: unknown
}

const DISALLOWED_PRIVATE_VPS_SUFFIXES = ['.groq.com', '.openai.com', '.anthropic.com'] as const
let testOverride: Partial<PlatformAiConfigInput> | null = null

export function setPlatformAiConfigTestOverride(override: Partial<PlatformAiConfigInput> | null): void {
  testOverride = override
}

export function getDefaultPlatformAiConfig(): PlatformAiConfigRecord {
  return {
    sttProvider: PLATFORM_AI_CONFIG.defaults.sttProvider,
    autoFallbackEnabled: PLATFORM_AI_CONFIG.defaults.autoFallbackEnabled,
    updatedBy: null,
    updatedAt: null,
  }
}

function isSttProvider(value: unknown): value is SttProvider {
  return typeof value === 'string' && (PLATFORM_AI_CONFIG.sttProviders as readonly string[]).includes(value)
}

export function getTrustedPrivateVpsOrigin(): string | null {
  const raw = process.env.VOICE_PRIVATE_STT_URL || process.env.VOICE_PRIVATE_REDACT_URL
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
  if (!isSttProvider(input.sttProvider) || typeof input.autoFallbackEnabled !== 'boolean') {
    return { valid: false, code: 'PLATFORM_AI_CONFIG_INVALID', error: 'Nieprawidłowy wybór dostawcy transkrypcji STT.' }
  }
  return { valid: true }
}

function mapRowToConfig(row: RawPlatformAiRow | null | undefined): PlatformAiConfigRecord {
  const base = getDefaultPlatformAiConfig()
  if (!row) return base
  return {
    sttProvider: isSttProvider(row.stt_provider) ? row.stt_provider : base.sttProvider,
    autoFallbackEnabled: typeof row.auto_fallback_enabled === 'boolean'
      ? row.auto_fallback_enabled
      : base.autoFallbackEnabled,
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
  const hasKey = (val: string | undefined) => Boolean(val && val.trim().length > 0)
  return {
    voicePrivateSttUrl: hasHttpsUrl(process.env.VOICE_PRIVATE_STT_URL),
    voicePrivateRedactUrl: hasHttpsUrl(process.env.VOICE_PRIVATE_REDACT_URL),
    voicePrivateSttToken: hasKey(process.env.VOICE_PRIVATE_STT_TOKEN) || hasKey(process.env.VOICE_PRIVATE_REDACT_TOKEN),
    groqApiKey: hasKey(process.env.GROQ_API_KEY),
  }
}

export async function checkPrivateVpsHealth(fetcher: typeof fetch = fetch): Promise<PrivateVpsHealthStatus> {
  const origin = getTrustedPrivateVpsOrigin()
  if (!origin) {
    return {
      ok: false,
      status: null,
      latencyMs: 0,
      error: 'Brak skonfigurowanego adresu HTTPS prywatnego VPS (VOICE_PRIVATE_STT_URL lub VOICE_PRIVATE_REDACT_URL).',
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
