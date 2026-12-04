/**
 * Raport tools/sc-clean-db.mjs bez danych kont (SEC-DEV-TARGET-GUARD, #375, AC3):
 * konto opisuje identyfikator, rola i placówka. Adres e-mail nie trafia na wyjście,
 * także w trybie podglądu (dry-run) i przy błędach usuwania.
 */
export function describeAccount(user) {
  const role = user.app_metadata?.role || user.user_metadata?.role || 'brak roli'
  const org = user.app_metadata?.organization_id || user.user_metadata?.organization_id || 'brak org'
  return `[${user.id}] (rola: ${role}, org: ${org})`
}
