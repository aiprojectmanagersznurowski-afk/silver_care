import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { EuLlmConfig, EuLlmMessage } from '@/lib/eu-llm-client'

export function ensureLlmEnvLoaded(): void {
  if (typeof process === 'undefined' || !process.env || process.env.VITEST) return
  if (process.env.ALLOW_DEMO_GROQ_FALLBACK === 'true' && process.env.GROQ_API_KEY) return
  try {
    for (const candidate of [
      resolve(process.cwd(), '.env.local'),
      resolve(process.cwd(), '../../.env.local'),
      resolve(process.cwd(), '../.env.local'),
    ]) {
      if (!existsSync(candidate)) continue
      for (const line of readFileSync(candidate, 'utf8').split('\n')) {
        const trimmed = line.trim()
        const idx = trimmed && !trimmed.startsWith('#') ? trimmed.indexOf('=') : -1
        if (idx <= 0) continue
        const key = trimmed.slice(0, idx).trim()
        let val = trimmed.slice(idx + 1).trim()
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1)
        }
        if (!process.env[key]) process.env[key] = val
      }
      break
    }
  } catch {
    // ignoruj błędy odczytu .env.local
  }
}

async function postChatCompletion(
  config: EuLlmConfig,
  model: string,
  messages: EuLlmMessage[],
  temperature: number,
  maxTokens: number,
): Promise<Response> {
  return fetch(config.endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(45_000),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
  })
}

export async function executeChatCompletionRequest(
  config: EuLlmConfig,
  messages: EuLlmMessage[],
  temperature: number,
  maxTokens: number,
): Promise<string> {
  const requestMaxTokens = config.region === 'US_DEMO_INTERIM' ? Math.max(maxTokens, 1500) : maxTokens
  let response: Response
  try {
    response = await postChatCompletion(config, config.model, messages, temperature, requestMaxTokens)
  } catch {
    throw Object.assign(new Error('EU LLM network failure'), { availabilityFailure: true })
  }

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
    const availabilityFailure = response.status >= 500 || response.status === 429
    throw Object.assign(new Error(`EU LLM request failed (${config.model}) status: ${response.status}`), {
      status: response.status,
      availabilityFailure,
    })
  }
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content
  if (!text || typeof text !== 'string') throw new Error('Pusta odpowiedź z europejskiego modelu LLM')
  return text
}

export function isLlmAvailabilityFailure(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'availabilityFailure' in err
    && (err as { availabilityFailure?: unknown }).availabilityFailure === true
}
