/**
 * SEC-DEV-TARGET-GUARD (#375, NFR-SEC-08): narzędzia deweloperskie, testy DB i E2E oraz automaty
 * agentów łączą się wyłącznie z celami z SYNTHETIC_TARGETS (kontrakt integracji). Sprawdzenie
 * następuje przed pierwszym połączeniem. Komunikat odmowy podaje powód, host i port, nigdy
 * użytkownika, hasła ani klucza z adresu.
 */
import { SYNTHETIC_TARGETS } from '../../contracts/integration.contract.mjs'

const DEFAULT_PORTS = { 'http:': 80, 'https:': 443, 'postgres:': 5432, 'postgresql:': 5432 }

const parse = (raw) => {
  try {
    const url = new URL(raw)
    if (!url.hostname) return null
    const port = url.port ? Number(url.port) : DEFAULT_PORTS[url.protocol]
    return { host: url.hostname.toLowerCase(), port }
  } catch {
    return null
  }
}

/**
 * @param {{ apiUrl?: string, dbUrl?: string, need?: Array<'api' | 'db'> }} target
 * @returns {{ ok: true } | { ok: false, reason: string, detail?: string }}
 */
export function checkSyntheticTarget({ apiUrl, dbUrl, need = ['api', 'db'] }) {
  const parts = []
  for (const [kind, raw, ports] of [['api', apiUrl, SYNTHETIC_TARGETS.apiPorts], ['db', dbUrl, SYNTHETIC_TARGETS.dbPorts]]) {
    if (!raw) {
      if (need.includes(kind)) return { ok: false, reason: `missing_${kind}` }
      continue
    }
    const parsed = parse(raw)
    if (!parsed) return { ok: false, reason: 'invalid_url', detail: kind }
    if (!SYNTHETIC_TARGETS.hosts.includes(parsed.host)) return { ok: false, reason: 'host_not_allowed', detail: `${kind} ${parsed.host}` }
    if (!ports.includes(parsed.port)) return { ok: false, reason: 'port_not_allowed', detail: `${kind} ${parsed.host}:${parsed.port}` }
    parts.push(parsed)
  }
  if (parts.length === 2 && parts[0].host !== parts[1].host) {
    return { ok: false, reason: 'inconsistent_hosts', detail: `api ${parts[0].host}, db ${parts[1].host}` }
  }
  return { ok: true }
}

/** Rzuca `SYNTHETIC_TARGET_REFUSED: <powód>`, zanim wywołujący otworzy jakiekolwiek połączenie. */
export function assertSyntheticTarget(target) {
  const result = checkSyntheticTarget(target)
  if (!result.ok) {
    const detail = result.detail ? ` (${result.detail})` : ''
    throw new Error(`SYNTHETIC_TARGET_REFUSED: ${result.reason}${detail}. Dozwolony jest wyłącznie lokalny Supabase (supabase start), SEC-DEV-TARGET-GUARD.`)
  }
}
