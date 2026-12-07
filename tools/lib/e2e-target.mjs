/**
 * Jeden zestaw adresów dla E2E (SEC-DEV-TARGET-GUARD, #375; uwaga z review #431).
 * playwright.config.ts liczy go przy ładowaniu konfiguracji, czyli przed startem webServer i globalSetup,
 * i przekazuje te same wartości serwerowi aplikacji; scripts/setup-e2e-users.mjs używa tej samej funkcji.
 * Rozbieżne SUPABASE_URL i NEXT_PUBLIC_SUPABASE_URL albo cel spoza SYNTHETIC_TARGETS kończą się odmową.
 */
import { SYNTHETIC_TARGETS } from '../../contracts/integration.contract.mjs'
import { assertSyntheticTarget } from './synthetic-target.mjs'

export const DEFAULT_E2E_BASE_URL = 'http://localhost:3001'

const refuse = (reason) => {
  throw new Error(`SYNTHETIC_TARGET_REFUSED: ${reason}. Dozwolony jest wyłącznie lokalny Supabase (supabase start), SEC-DEV-TARGET-GUARD.`)
}

export function resolveE2ETarget(env = process.env) {
  if (env.SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_URL !== env.NEXT_PUBLIC_SUPABASE_URL) refuse('inconsistent_api')
  const apiUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
  const dbUrl = env.DATABASE_URL
  assertSyntheticTarget({ apiUrl, dbUrl })

  const baseUrl = env.PLAYWRIGHT_BASE_URL || DEFAULT_E2E_BASE_URL
  let host = ''
  try {
    host = new URL(baseUrl).hostname.toLowerCase()
  } catch {
    refuse('base_url_invalid')
  }
  if (!SYNTHETIC_TARGETS.hosts.includes(host)) refuse('base_url_not_allowed')

  const anonKey = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  return { apiUrl, anonKey, dbUrl, baseUrl }
}
