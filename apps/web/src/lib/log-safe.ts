// Rozpoznane nazwy błędów (Supabase Auth, fetch) i kody (Supabase Auth ErrorCode, sieć Node/undici).
const KNOWN_ERROR_NAMES = new Set([
  'Error', 'TypeError', 'AbortError', 'TimeoutError',
  'AuthApiError', 'AuthRetryableFetchError', 'AuthUnknownError', 'AuthWeakPasswordError',
  'AuthInvalidCredentialsError', 'AuthSessionMissingError',
])
const KNOWN_ERROR_CODES = new Set([
  'unexpected_failure', 'validation_failed', 'bad_json', 'bad_jwt', 'not_admin', 'no_authorization', 'conflict',
  'email_exists', 'user_already_exists', 'user_not_found', 'user_banned', 'signup_disabled', 'email_provider_disabled',
  'email_address_invalid', 'email_address_not_authorized', 'over_request_rate_limit', 'over_email_send_rate_limit',
  'request_timeout', 'hook_timeout', 'hook_timeout_after_retry',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ABORT_ERR', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET',
])
// Kody PostgreSQL (SQLSTATE, np. 23505, P0001) i PostgREST (PGRST116): stały format bez miejsca na adres czy link.
const DATABASE_CODE = /^(?:[0-9A-Z]{5}|PGRST\d{3})$/

const knownCode = (code: unknown) =>
  typeof code === 'string' && (KNOWN_ERROR_CODES.has(code) || DATABASE_CODE.test(code))

/**
 * SEC-NO-PII-LOGS (ADR-008): opis błędu do logu — wyłącznie rozpoznana nazwa, rozpoznany kod
 * i liczbowy status HTTP. `message`, `details`, treść odpowiedzi dostawcy i dowolny tekst w polach
 * metadanych mogą zawierać adres e-mail, link zaproszenia lub wartości z zapytania, więc każde
 * pole spoza listy zamienia się w `unknown` (review #383).
 * Użycie: console.error('[KONTEKST] kod_zdarzenia', errorCodeForLog(err)).
 */
export function errorCodeForLog(err: unknown): string {
  if (!err || typeof err !== 'object') return 'unknown'
  const { name, code, status } = err as { name?: unknown; code?: unknown; status?: unknown }
  const parts: string[] = []
  if (name !== undefined) parts.push(typeof name === 'string' && KNOWN_ERROR_NAMES.has(name) ? name : 'unknown')
  if (code !== undefined) parts.push(knownCode(code) ? (code as string) : 'unknown')
  if (status !== undefined) {
    parts.push(typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? String(status) : 'unknown')
  }
  return [...new Set(parts)].join(' ') || 'unknown'
}
