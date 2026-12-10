/**
 * Klient modelu językowego Groq — jedyny zewnętrzny dostawca AI (ADR-024, SEC-AI-LLM-EGRESS).
 *
 * Etapy CLASSIFY, GENERATE, HANDOVER_STRUCTURE i TASK_PROPOSE idą jedną ścieżką, w każdym trybie
 * danych i dla każdej placówki. Adres pochodzi z AI_EGRESS, model z PROVIDERS.GROQ.allowedModels.LLM,
 * a konfiguracja wyłącznie ze zmiennych AI_ENV (GROQ_API_KEY, GROQ_LLM_MODEL, VOICE_DATA_MODE).
 *
 * Brak klucza, model spoza listy albo błąd odpowiedzi kończy się błędem — bez modelu zastępczego
 * i bez wymyślonej treści. Komunikaty zawierają tylko kody i status HTTP, nigdy promptu ani odpowiedzi.
 * Granica MDR (redakcja przed GENERATE, ADR-007) należy do wywołujących i nie zmienia się tutaj.
 */
import { PROVIDERS } from '@silvercare/contracts/src/generated/integration'
import { aiEgressUrl, assertLlmEgress, readVoiceDataMode } from '@/lib/ai-egress'

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** Wynik wywołania z modelem faktycznie użytym w żądaniu (zapis do ai_model, ADR-024). */
export interface LlmCompletion {
  text: string
  model: string
}

export interface LlmConfig {
  endpoint: string
  model: string
}

const groq = PROVIDERS.find((provider) => provider.id === 'GROQ') as { allowedModels: { LLM: readonly string[] } }
const ALLOWED_MODELS = groq.allowedModels.LLM

/** Adres i model z kontraktu. Model spoza allowedModels (np. preview albo Compound) jest odrzucany. */
export function getLlmConfig(): LlmConfig {
  const model = process.env.GROQ_LLM_MODEL || ALLOWED_MODELS[0]
  if (!ALLOWED_MODELS.includes(model)) {
    throw new Error('[LLM-MODEL] Model spoza PROVIDERS.GROQ.allowedModels. Żądanie nie zostało wysłane.')
  }
  return { endpoint: aiEgressUrl('GROQ_CHAT'), model }
}

export async function callLlmCompletion(
  messages: LlmMessage[],
  temperature: number = 0.1,
  maxTokens: number = 600
): Promise<LlmCompletion> {
  const mode = readVoiceDataMode()
  const { endpoint, model } = getLlmConfig()
  assertLlmEgress(endpoint, mode)
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    throw new Error('[LLM-CONFIG] Brak GROQ_API_KEY. Żądanie nie zostało wysłane.')
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(45_000),
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
  })
  if (!response.ok) {
    // Bez treści odpowiedzi w komunikacie: może odbijać fragmenty promptu.
    throw new Error(`[LLM-RESPONSE] LLM request failed (groq/${model}) status: ${response.status}`)
  }
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content
  if (!text || typeof text !== 'string') {
    throw new Error('[LLM-RESPONSE] Pusta odpowiedź modelu językowego.')
  }
  return { text, model: `groq/${model}` }
}
