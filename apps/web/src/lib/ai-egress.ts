/**
 * Kontrola ruchu do zewnętrznych modeli AI (SEC-AI-LLM-EGRESS, #377, ADR-024).
 *
 * Żądanie wychodzi wyłącznie na dokładny adres z AI_EGRESS (schemat + host + ścieżka), dla etapu
 * i trybu danych, w którym adres jest dozwolony. Tryb danych musi być jawnie ustawiony w
 * VOICE_DATA_MODE — brak albo wartość nieznana oznacza odmowę, zanim powstanie jakiekolwiek żądanie.
 * Komunikaty błędów zawierają tylko kody i nazwy etapów, nigdy adresu ani treści.
 */
import { AI_EGRESS } from '@silvercare/contracts/src/generated/integration'

export type VoiceDataMode = (typeof AI_EGRESS.dataModes)[number]
export type AiEgressStage = 'CLASSIFY' | 'GENERATE' | 'HANDOVER_STRUCTURE' | 'TASK_PROPOSE' | 'TRANSCRIBE' | 'REDACT'

export function readVoiceDataMode(): VoiceDataMode {
  const raw = process.env[AI_EGRESS.dataModeEnv]
  const mode = AI_EGRESS.dataModes.find((allowed) => allowed === raw)
  if (!mode) {
    throw new Error(`[AI-EGRESS-MODE] Brak zatwierdzonego trybu danych (${AI_EGRESS.dataModeEnv}). Żądanie nie zostało wysłane.`)
  }
  return mode
}

function parseEndpoint(endpoint: string): URL | null {
  if (!URL.canParse(endpoint)) return null
  const url = new URL(endpoint)
  if (url.username || url.password || url.search || url.hash) return null
  return url
}

function isLocalMock(url: URL, mode: VoiceDataMode): boolean {
  const { hosts, dataModes } = AI_EGRESS.localMock
  return (dataModes as readonly string[]).includes(mode)
    && (hosts as readonly string[]).includes(url.hostname)
    && ['http:', 'https:'].includes(url.protocol)
}

/** Rzuca błąd, jeśli adres nie jest dozwolony dla etapu i trybu danych. */
export function assertAiEgress(stage: AiEgressStage, endpoint: string, mode: VoiceDataMode): void {
  const url = parseEndpoint(endpoint)
  if (url && isLocalMock(url, mode)) return
  const target = url ? `${url.protocol}//${url.host}${url.pathname}` : null
  const entry = AI_EGRESS.endpoints.find((candidate) => candidate.url === target)
  if (!entry || !(entry.dataModes as readonly string[]).includes(mode)) {
    throw new Error(`[AI-EGRESS-ENDPOINT] Adres modelu spoza listy AI_EGRESS dla etapu ${stage}. Żądanie nie zostało wysłane.`)
  }
  if (!(entry.stages as readonly string[]).includes(stage)) {
    throw new Error(`[AI-EGRESS-STAGE] Adres ${entry.id} nie jest dozwolony na etapie ${stage}. Żądanie nie zostało wysłane.`)
  }
}

/**
 * Adres dozwolony dla wszystkich etapów LLM wspólnego klienta modeli. Z `region: 'EU'` wymaga
 * wpisu z regionem EU (slot EU_LLM_ENDPOINT, INFRA-EU-REGION). Błąd niesie też kod [EU-LLM-REGION].
 */
export function assertLlmEgress(endpoint: string, mode: VoiceDataMode, region?: 'EU'): void {
  try {
    for (const stage of AI_EGRESS.llmStages) assertAiEgress(stage, endpoint, mode)
    const url = parseEndpoint(endpoint)
    if (region && url && !isLocalMock(url, mode)) {
      const entry = AI_EGRESS.endpoints.find((candidate) => candidate.url === `${url.protocol}//${url.host}${url.pathname}`)
      if (entry?.region !== region) {
        throw new Error('[AI-EGRESS-ENDPOINT] Adres spoza regionu EOG w konfiguracji modelu EOG. Żądanie nie zostało wysłane.')
      }
    }
  } catch (error) {
    throw new Error(`[EU-LLM-REGION] ${(error as Error).message}`)
  }
}

export function aiEgressUrl(id: string): string {
  const entry = AI_EGRESS.endpoints.find((candidate) => candidate.id === id)
  if (!entry) throw new Error(`[AI-EGRESS-ENDPOINT] Brak wpisu ${id} w AI_EGRESS.`)
  return entry.url
}
