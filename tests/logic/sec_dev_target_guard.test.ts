import { describe, expect, it } from 'vitest'
import { assertSyntheticTarget, checkSyntheticTarget } from '../../tools/lib/synthetic-target.mjs'
import { SYNTHETIC_TARGETS } from '../../contracts/integration.contract.mjs'

/**
 * @REQ: SEC-DEV-TARGET-GUARD
 *
 * #375 (audyt SEC-AI-001): narzędzia deweloperskie, testy DB i E2E oraz automaty agentów
 * łączą się wyłącznie z celami z SYNTHETIC_TARGETS (decyzja Michała 2026-12-04: tylko lokalny
 * Supabase). Sprawdzenie następuje przed pierwszym połączeniem i nie ujawnia hasła z adresu bazy.
 * Adresy w teście są syntetyczne.
 */
const LOCAL_API = 'http://127.0.0.1:54321'
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const REMOTE_API = 'https://abcdefghijklmnop.supabase.co'
const REMOTE_DB = 'postgresql://postgres.abcdefghijklmnop:TajneHaslo123@aws-0-eu-central-1.pooler.supabase.com:6543/postgres'

describe('Cele syntetyczne narzędzi deweloperskich (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  it('lista celów pochodzi z kontraktu i obejmuje tylko lokalny Supabase @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(SYNTHETIC_TARGETS.hosts).toEqual(['127.0.0.1', 'localhost'])
    expect(SYNTHETIC_TARGETS.remoteProjects).toEqual([])
  })

  it('dopuszcza lokalne API i bazę @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(checkSyntheticTarget({ apiUrl: LOCAL_API, dbUrl: LOCAL_DB })).toEqual({ ok: true })
    expect(checkSyntheticTarget({ apiUrl: 'http://localhost:54321', dbUrl: 'postgres://postgres:x@localhost:54322/postgres' })).toEqual({ ok: true })
    expect(checkSyntheticTarget({ dbUrl: LOCAL_DB, need: ['db'] })).toEqual({ ok: true })
  })

  it('odmawia przy braku adresu @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(checkSyntheticTarget({ dbUrl: LOCAL_DB })).toMatchObject({ ok: false, reason: 'missing_api' })
    expect(checkSyntheticTarget({ apiUrl: LOCAL_API })).toMatchObject({ ok: false, reason: 'missing_db' })
  })

  it('odmawia dla zdalnych projektów Supabase, także stagingu @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(checkSyntheticTarget({ apiUrl: REMOTE_API, dbUrl: LOCAL_DB })).toMatchObject({ ok: false, reason: 'host_not_allowed' })
    expect(checkSyntheticTarget({ apiUrl: LOCAL_API, dbUrl: REMOTE_DB })).toMatchObject({ ok: false, reason: 'host_not_allowed' })
  })

  it('odmawia dla portu spoza listy i niepoprawnego adresu @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(checkSyntheticTarget({ apiUrl: LOCAL_API, dbUrl: 'postgresql://postgres:x@127.0.0.1:5432/postgres' })).toMatchObject({ ok: false, reason: 'port_not_allowed' })
    expect(checkSyntheticTarget({ apiUrl: 'http://127.0.0.1:3000', dbUrl: LOCAL_DB })).toMatchObject({ ok: false, reason: 'port_not_allowed' })
    expect(checkSyntheticTarget({ apiUrl: 'nie-adres', dbUrl: LOCAL_DB })).toMatchObject({ ok: false, reason: 'invalid_url' })
  })

  it('odmawia, gdy API i baza wskazują różne hosty @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(checkSyntheticTarget({ apiUrl: 'http://localhost:54321', dbUrl: LOCAL_DB })).toMatchObject({ ok: false, reason: 'inconsistent_hosts' })
  })

  it('assertSyntheticTarget rzuca kod odmowy bez hasła i bez pełnego adresu @REQ: SEC-DEV-TARGET-GUARD', () => {
    let message = ''
    try {
      assertSyntheticTarget({ apiUrl: LOCAL_API, dbUrl: REMOTE_DB })
    } catch (err) {
      message = (err as Error).message
    }
    expect(message).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
    expect(message).not.toContain('TajneHaslo123')
    expect(message).not.toContain('postgres.abcdefghijklmnop')
    expect(() => assertSyntheticTarget({ apiUrl: LOCAL_API, dbUrl: LOCAL_DB })).not.toThrow()
  })
})
