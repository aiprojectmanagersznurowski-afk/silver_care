import { describe, expect, it } from 'vitest'
import { errorCodeForLog } from '../../apps/web/src/lib/log-safe'

/**
 * @REQ: SEC-NO-PII-LOGS
 *
 * #385 partia 1: wspólny pomocnik logów błędów w lib/log-safe.ts (dotąd w org-admin-invite.ts).
 * Do logu trafia nazwa, kod i status błędu, nigdy `message` ani treść błędu podanego jako tekst,
 * bo komunikaty Supabase Auth, PostgREST i dostawców mogą zawierać adres albo wartości z zapytania.
 * Dane w teście są syntetyczne.
 */
const EMAIL = 'osoba.syntetyczna@example.test'

describe('errorCodeForLog w lib/log-safe (@REQ: SEC-NO-PII-LOGS)', () => {
  it('zwraca nazwę błędu bez message @REQ: SEC-NO-PII-LOGS', () => {
    const result = errorCodeForLog(new TypeError(`fetch failed for ${EMAIL}`))
    expect(result).toBe('TypeError')
    expect(result).not.toContain(EMAIL)
  })

  it('zwraca nazwę, kod i status błędu Supabase @REQ: SEC-NO-PII-LOGS', () => {
    const authError = Object.assign(new Error(`User ${EMAIL} already registered`), {
      name: 'AuthApiError', code: 'email_exists', status: 422,
    })
    expect(errorCodeForLog(authError)).toBe('AuthApiError email_exists 422')
  })

  it('obsługuje obiekt błędu PostgREST bez nazwy @REQ: SEC-NO-PII-LOGS', () => {
    expect(errorCodeForLog({ code: '23505', message: `duplicate key (email)=(${EMAIL})`, details: EMAIL })).toBe('23505')
  })

  it('nie przepuszcza tekstu, liczb ani pustych wartości jako błędu @REQ: SEC-NO-PII-LOGS', () => {
    for (const value of [`błąd dla ${EMAIL}`, null, undefined, 42, {}]) {
      expect(errorCodeForLog(value), String(value)).toBe('unknown')
    }
  })
})
