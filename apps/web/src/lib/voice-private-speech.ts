export interface PrivateSpeechSegment {
  start_ms: number
  end_ms: number
  text: string
}

export interface VoiceStaffIdentity {
  id: string
  name: string
}

export type SpeechConfiguration = { url: URL; token: string }
const maxResponseBytes = 1_048_576

function validHttpsEndpoint(raw: string | undefined): URL | null {
  const url = raw && URL.canParse(raw) ? new URL(raw) : null
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    return null
  }
  return url
}

export function readSpeechConfiguration(): SpeechConfiguration {
  const url = validHttpsEndpoint(process.env.VOICE_PRIVATE_STT_URL)
  const token = process.env.VOICE_PRIVATE_STT_TOKEN
  if (!url || !token) {
    throw new Error('VOICE_STT_CONFIGURATION')
  }
  return { url, token }
}

async function readLimitedJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('VOICE_STT_RESPONSE_INVALID')
  const decoder = new TextDecoder()
  let raw = ''
  let size = 0
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength
      if (size > maxResponseBytes) throw new Error('VOICE_STT_RESPONSE_INVALID')
      raw += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(raw + decoder.decode())
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export function parseSpeechSegments(value: unknown): PrivateSpeechSegment[] {
  const segments = (value as { segments?: unknown } | null)?.segments
  if (!Array.isArray(segments) || segments.length > 250) throw new Error('VOICE_STT_RESPONSE_INVALID')
  let previousEnd = 0
  return segments.map((item) => {
    const { start_ms, end_ms, text } = (item ?? {}) as PrivateSpeechSegment
    if (!Number.isSafeInteger(start_ms) || start_ms < previousEnd || !Number.isSafeInteger(end_ms)
      || end_ms <= start_ms || end_ms > 2_147_483_647 || typeof text !== 'string'
      || !text.trim() || text.length > 12_000) {
      throw new Error('VOICE_STT_RESPONSE_INVALID')
    }
    previousEnd = end_ms
    return { start_ms, end_ms, text: text.trim() }
  })
}

export async function readPrivateSpeech(
  config: SpeechConfiguration, audio: Blob, fetcher: typeof fetch = fetch,
): Promise<PrivateSpeechSegment[]> {
  const response = await fetcher(config.url, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.token}`, 'content-type': audio.type || 'application/octet-stream' },
    body: audio, redirect: 'error', signal: AbortSignal.timeout(90_000), cache: 'no-store',
  }).catch(() => {
    throw Object.assign(new Error('VOICE_STT_UNAVAILABLE'), { transient: true })
  })
  if (!response.ok) {
    const transient = response.status >= 500
    throw Object.assign(new Error(transient ? 'VOICE_STT_UNAVAILABLE' : 'VOICE_STT_CLIENT_ERROR'), {
      status: response.status,
      transient,
    })
  }
  const value = await readLimitedJson(response).catch(() => { throw new Error('VOICE_STT_RESPONSE_INVALID') })
  return parseSpeechSegments(value)
}

function normalizeName(text: string) {
  return text.toLocaleLowerCase('pl').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').trim()
}

export function hasExplicitVoiceIntroduction(text: string) {
  return /^(?:(?:dzien dobry|czesc)[, ]+)?(?:nazywam sie|(?:(?:tutaj|tu) )?mowi)\s+\p{L}/u
    .test(normalizeName(text.slice(0, 400)))
}

export function findDeclaredVoiceAuthor(text: string, staff: readonly VoiceStaffIdentity[]) {
  const statements = normalizeName(text.slice(0, 400)).split(/[.!?;\n]+/)
  const introduction = /^(?:(?:dzien dobry|czesc)[, ]+)?(?:nazywam sie|jestem|(?:(?:tutaj|tu) )?mowi|tu)\s+(.+)$/u
  if (!introduction.test(statements[0]?.trim() ?? '')) return null
  const names = statements.flatMap((statement) => {
    const name = introduction.exec(statement.trim())?.[1]?.split(',', 1)[0].trim()
    return name && /\p{L}+\s+\p{L}+/u.test(name) ? [name] : []
  })
  const identities = new Set(names)
  if (identities.size !== 1) return null
  const matches = staff.filter(({ name }) => identities.has(normalizeName(name)))
  return matches.length === 1 ? matches[0].id : null
}

export function readRedactionUrl(config: SpeechConfiguration) {
  const url = validHttpsEndpoint(process.env.VOICE_PRIVATE_REDACT_URL)
  if (!url || url.origin !== config.url.origin || url.pathname === config.url.pathname) {
    throw new Error('VOICE_REDACTION_CONFIGURATION')
  }
  return url
}

export function readRedactionConfiguration(speechConfig?: SpeechConfiguration): SpeechConfiguration {
  if (speechConfig?.url && speechConfig?.token) {
    return { url: readRedactionUrl(speechConfig), token: speechConfig.token }
  }
  const redactUrl = validHttpsEndpoint(process.env.VOICE_PRIVATE_REDACT_URL)
  const token = process.env.VOICE_PRIVATE_REDACT_TOKEN || process.env.VOICE_PRIVATE_STT_TOKEN
  const optionalSttUrl = validHttpsEndpoint(process.env.VOICE_PRIVATE_STT_URL)
  if (
    !redactUrl
    || !token
    || (optionalSttUrl && (redactUrl.origin !== optionalSttUrl.origin || redactUrl.pathname === optionalSttUrl.pathname))
  ) {
    throw new Error('VOICE_REDACTION_CONFIGURATION')
  }
  return { url: redactUrl, token }
}

export async function redactPrivately(
  config: SpeechConfiguration | undefined, raw: string, fetcher: typeof fetch = fetch,
) {
  const resolved = readRedactionConfiguration(config)
  const response = await fetcher(resolved.url, {
    method: 'POST',
    headers: { authorization: `Bearer ${resolved.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text: raw }), redirect: 'error', signal: AbortSignal.timeout(25_000), cache: 'no-store',
  }).catch(() => { throw new Error('VOICE_REDACTION_UNAVAILABLE') })
  if (!response.ok) throw new Error('VOICE_REDACTION_UNAVAILABLE')
  const payload = await readLimitedJson(response).catch(() => { throw new Error('VOICE_REDACTION_INVALID') })
  const value = (payload as { redacted_transcript?: unknown } | null)?.redacted_transcript
  if (typeof value !== 'string' || value.length > 12_000) throw new Error('VOICE_REDACTION_INVALID')
  return value
}
