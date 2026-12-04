import { PLATFORM_AI_CONFIG } from '@silvercare/contracts/src/generated/integration'
import {
  ensureLlmEnvLoaded,
  executeChatCompletionRequest,
  isLlmAvailabilityFailure,
} from '@/lib/eu-llm-http'
import {
  getPlatformAiConfig,
  getTrustedPrivateVpsOrigin,
  isGroqDemoAllowedByEnv,
  isVoiceRealDataPilotEnv,
  type LlmProvider,
} from '@/lib/platform-ai-config'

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

export const CANONICAL_EU_LLM_MODELS = PLATFORM_AI_CONFIG.canonicalEuLlmModels
export type CanonicalEuLlmModelId = (typeof CANONICAL_EU_LLM_MODELS)[number]

export interface EuLlmCompletionWithProvenance {
  text: string
  model: CanonicalEuLlmModelId
  region: 'EU'
}

const EU_LLM_MODEL_ALIASES: Readonly<Record<string, CanonicalEuLlmModelId>> = PLATFORM_AI_CONFIG.euLlmModelAliases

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
  const endpoint = process.env.EU_LLM_ENDPOINT || 'https://api.mistral.ai/v1/chat/completions'
  const apiKey = process.env.EU_LLM_API_KEY || process.env.MISTRAL_API_KEY || 'mock_eu_llm_key'
  const model = process.env.EU_LLM_MODEL || 'mistral-small-latest'
  return { endpoint, apiKey, model, region: 'EU' }
}

export function isEuEndpoint(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.username || url.password || url.search || url.hash) return false
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1') return ['http:', 'https:'].includes(url.protocol)
  if (url.protocol !== 'https:') return false
  const trustedVpsOrigin = getTrustedPrivateVpsOrigin()
  if (trustedVpsOrigin && url.origin === trustedVpsOrigin) return true
  return (
    host === 'mistral.ai'
    || host.endsWith('.mistral.ai')
    || host.endsWith('.eu')
    || /(^|\.)(eu-[a-z0-9-]+|europe-[a-z0-9-]+)\./.test(host)
  )
}

export function isVoiceRealDataPilot(): boolean {
  return isVoiceRealDataPilotEnv()
}

function getDemoGroqFallbackConfig(): EuLlmConfig | null {
  ensureLlmEnvLoaded()
  if (!isGroqDemoAllowedByEnv()) return null
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null
  return {
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    apiKey,
    model: process.env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile',
    region: 'US_DEMO_INTERIM',
  }
}

function getPrivateVpsLlmConfig(): EuLlmConfig {
  const origin = getTrustedPrivateVpsOrigin()
  const endpoint = process.env.VOICE_PRIVATE_LLM_URL || (origin ? `${origin}/v1/chat/completions` : '')
  const apiKey = process.env.VOICE_PRIVATE_STT_TOKEN || process.env.EU_LLM_API_KEY || ''
  const model = process.env.VOICE_PRIVATE_LLM_MODEL || 'qwen2.5:3b'
  return { endpoint, apiKey, model, region: 'EU' }
}

function assertValidLlmConfig(config: EuLlmConfig): void {
  if (config.region === 'EU' && !isEuEndpoint(config.endpoint)) {
    throw new Error('[EU-LLM-REGION] Endpoint modelu językowego nie znajduje się w EOG. Żądanie nie zostało wysłane.')
  }
  if (!config.apiKey || config.apiKey === 'mock_eu_llm_key') {
    throw new Error(
      '[EU-LLM-CONFIG] Brak skonfigurowanego klucza API europejskiego modelu LLM (EU_LLM_API_KEY lub MISTRAL_API_KEY).',
    )
  }
}

function resolveProviderConfig(provider: LlmProvider, allowLegacyDemoEnvFallback: boolean): EuLlmConfig {
  if (provider === 'private_vps') return getPrivateVpsLlmConfig()
  if (provider === 'groq_demo') {
    if (!isGroqDemoAllowedByEnv()) {
      throw new Error('[GROQ_DEMO_FORBIDDEN] ADR-015: tryb groq_demo jest zablokowany na serwerze.')
    }
    const demo = getDemoGroqFallbackConfig()
    if (!demo) throw new Error('[EU-LLM-CONFIG] Brak skonfigurowanego klucza GROQ_API_KEY dla trybu demo.')
    return demo
  }
  const euConfig = getEuLlmConfig()
  const hasEuKey = Boolean(euConfig.apiKey && euConfig.apiKey !== 'mock_eu_llm_key')
  if (allowLegacyDemoEnvFallback && !hasEuKey && isEuEndpoint(euConfig.endpoint)) {
    const demo = getDemoGroqFallbackConfig()
    if (demo) {
      console.warn(
        '[EU-LLM-DEMO-FALLBACK] ADR-015: brak klucza EU, użyto Groq w trybie demo (ALLOW_DEMO_GROQ_FALLBACK=true).',
      )
      return demo
    }
  }
  return euConfig
}

async function runValidatedCompletion(
  config: EuLlmConfig,
  messages: EuLlmMessage[],
  temperature: number,
  maxTokens: number,
): Promise<string> {
  assertValidLlmConfig(config)
  return executeChatCompletionRequest(config, messages, temperature, maxTokens)
}

export async function callEuLlmCompletionWithProvenance(
  messages: EuLlmMessage[],
  temperature: number = 0.1,
  maxTokens: number = 600,
): Promise<EuLlmCompletionWithProvenance> {
  ensureLlmEnvLoaded()
  const platformCfg = await getPlatformAiConfig()
  if (platformCfg.llmProvider === 'groq_demo') {
    throw new Error('[EU-LLM-REGION] Provenance EOG nie dopuszcza dostawcy spoza EOG.')
  }
  const primary = resolveProviderConfig(platformCfg.llmProvider, false)
  assertValidLlmConfig(primary)
  const primaryModel = resolveCanonicalEuLlmModelId(primary.model)
  try {
    const text = await runValidatedCompletion(primary, messages, temperature, maxTokens)
    return { text, model: primaryModel, region: 'EU' }
  } catch (err: unknown) {
    if (
      isLlmAvailabilityFailure(err)
      && platformCfg.autoFallbackEnabled
      && platformCfg.llmFallbackProvider === 'mistral_eu'
      && platformCfg.llmProvider !== 'mistral_eu'
    ) {
      const fallbackCfg = resolveProviderConfig('mistral_eu', false)
      assertValidLlmConfig(fallbackCfg)
      const fallbackModel = resolveCanonicalEuLlmModelId(fallbackCfg.model)
      console.warn('[PLATFORM-AI-FALLBACK] stage=LLM_PROVENANCE from=private_vps to=mistral_eu')
      const text = await runValidatedCompletion(fallbackCfg, messages, temperature, maxTokens)
      return { text, model: fallbackModel, region: 'EU' }
    }
    throw err
  }
}

export async function callEuLlmCompletion(
  messages: EuLlmMessage[],
  temperature: number = 0.1,
  maxTokens: number = 600,
): Promise<string> {
  ensureLlmEnvLoaded()
  const platformCfg = await getPlatformAiConfig()
  const primary = resolveProviderConfig(platformCfg.llmProvider, !platformCfg.autoFallbackEnabled)
  try {
    return await runValidatedCompletion(primary, messages, temperature, maxTokens)
  } catch (err: unknown) {
    if (
      isLlmAvailabilityFailure(err)
      && platformCfg.autoFallbackEnabled
      && platformCfg.llmFallbackProvider
      && platformCfg.llmFallbackProvider !== platformCfg.llmProvider
    ) {
      const targetProvider = platformCfg.llmFallbackProvider
      const fallbackCfg = resolveProviderConfig(targetProvider, false)
      console.warn(`[PLATFORM-AI-FALLBACK] stage=LLM from=${platformCfg.llmProvider} to=${targetProvider}`)
      return runValidatedCompletion(fallbackCfg, messages, temperature, maxTokens)
    }
    throw err
  }
}
