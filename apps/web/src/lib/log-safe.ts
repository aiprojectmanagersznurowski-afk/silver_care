/**
 * SEC-NO-PII-LOGS (ADR-008): opis błędu do logu — wyłącznie nazwa, kod i status.
 * `message`, `details` i treść odpowiedzi z Supabase Auth, PostgREST albo dostawcy mogą zawierać
 * adres e-mail, link zaproszenia lub wartości z zapytania, więc nie trafiają do logu.
 * Użycie: console.error('[KONTEKST] kod_zdarzenia', errorCodeForLog(err)).
 */
export function errorCodeForLog(err: unknown): string {
  if (!err || typeof err !== 'object') return 'unknown'
  const { name, code, status } = err as { name?: unknown; code?: unknown; status?: unknown }
  const parts = [name, code, status].filter((v) => typeof v === 'string' || typeof v === 'number')
  return parts.join(' ') || 'unknown'
}
