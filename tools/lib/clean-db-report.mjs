/**
 * Raport tools/sc-clean-db.mjs bez danych kont (SEC-DEV-TARGET-GUARD, #375, AC3):
 * konto opisuje identyfikator, rola i placówka. Adres e-mail nie trafia na wyjście,
 * także w trybie podglądu (dry-run) i przy błędach usuwania. Metadane są edytowalne
 * (user_metadata), więc do raportu trafia tylko rola z kontraktu i UUID; reszta to stała etykieta.
 */
import { ROLES } from '../../contracts/roles.contract.mjs'

const KNOWN_ROLES = new Set(ROLES.map((role) => role.id))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const roleLabel = (value) => (value ? (KNOWN_ROLES.has(value) ? value : 'nieznana') : 'brak roli')
const uuidLabel = (value, missing) => (value ? (UUID.test(String(value)) ? value : 'nieznana') : missing)

export function describeAccount(user) {
  const id = UUID.test(String(user.id)) ? user.id : 'nieznany-id'
  const role = roleLabel(user.app_metadata?.role || user.user_metadata?.role)
  const org = uuidLabel(user.app_metadata?.organization_id || user.user_metadata?.organization_id, 'brak org')
  return `[${id}] (rola: ${role}, org: ${org})`
}
