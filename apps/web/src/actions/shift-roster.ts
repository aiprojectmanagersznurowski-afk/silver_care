'use server'

import { revalidatePath } from 'next/cache'
import { authorizeShiftStaff } from '@/lib/api-auth'

/**
 * Grafik zmian (NUR-SHIFT-LEAD, SC-NUR-12/AC1a): kierownik placówki wpisuje personel na zmianę i wyznacza kierownika zmiany.
 * Zapisy idą kontem użytkownika, więc uprawnienia, izolację placówek i zasady (jeden kierownik na zmianę i dzień,
 * kierownik tylko z personelu opiekuńczego tej placówki) egzekwuje baza — bez klucza service_role.
 */
export interface RosterActionResult {
  success?: boolean
  error?: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

async function requireOrgAdminSession() {
  const session = await authorizeShiftStaff()
  return session?.role === 'org_admin' ? session : { error: 'Grafik układa kierownik placówki z aktywną sesją.' }
}

function failure(prefix: string, error: { code?: string; message: string }): RosterActionResult {
  if (error.message.includes('SHIFT_ROSTER_FOREIGN_USER')) return { error: 'Do grafiku można wpisać tylko personel tej placówki.' }
  if (error.message.includes('SHIFT_LEAD_MUST_BE_NURSE')) return { error: 'Kierownikiem zmiany może być tylko personel opiekuńczy.' }
  if (error.code === '23505') return { error: 'Ta osoba jest już w grafiku tej zmiany.' }
  console.error(prefix, error.code)
  return { error: 'Nie udało się zapisać grafiku.' }
}

export async function addToRosterAction(input: { shiftDefinitionId: string; shiftDate: string; userIds: string[] }): Promise<RosterActionResult> {
  if (
    !input || !UUID_RE.test(input.shiftDefinitionId) || !DATE_RE.test(input.shiftDate)
    || !Array.isArray(input.userIds) || input.userIds.length === 0
    || input.userIds.some((id) => typeof id !== 'string' || !UUID_RE.test(id))
  ) {
    return { error: 'Niepoprawne dane wpisu do grafiku.' }
  }
  const session = await requireOrgAdminSession()
  if ('error' in session) return session

  const userIds = [...new Set(input.userIds.map((id) => id.toLowerCase()))].sort()
  // Jeden INSERT: błąd dowolnego wiersza wycofuje grupę. Istniejące wpisy zachowują funkcję kierownika.
  const { error } = await session.supabase.from('shift_roster').upsert(userIds.map((userId) => ({
    organization_id: session.orgId,
    shift_definition_id: input.shiftDefinitionId,
    shift_date: input.shiftDate,
    user_id: userId,
    is_shift_lead: false,
  })), {
    onConflict: 'shift_definition_id,shift_date,user_id',
    ignoreDuplicates: true,
  })
  if (error) return failure('[SHIFT_ROSTER_ADD_FAIL]', error)

  revalidatePath('/admin/shifts')
  return { success: true }
}

export async function removeFromRosterAction(rosterId: string): Promise<RosterActionResult> {
  if (!UUID_RE.test(rosterId)) return { error: 'Niepoprawny wpis grafiku.' }
  const session = await requireOrgAdminSession()
  if ('error' in session) return session

  const { supabase, orgId } = session
  const { error } = await supabase.from('shift_roster').delete().eq('organization_id', orgId).eq('id', rosterId)
  if (error) return failure('[SHIFT_ROSTER_REMOVE_FAIL]', error)

  revalidatePath('/admin/shifts')
  return { success: true }
}

/** Wyznacza kierownika zmiany: najpierw zdejmuje funkcję z poprzedniego (jeden na zmianę i dzień), potem nadaje wskazanemu. */
export async function setShiftLeadAction(rosterId: string): Promise<RosterActionResult> {
  if (!UUID_RE.test(rosterId)) return { error: 'Niepoprawny wpis grafiku.' }
  const session = await requireOrgAdminSession()
  if ('error' in session) return session

  const { supabase, orgId } = session
  const { data: target, error: readError } = await supabase
    .from('shift_roster')
    .select('shift_definition_id, shift_date')
    .eq('organization_id', orgId)
    .eq('id', rosterId)
    .single()
  if (readError || !target) return { error: 'Nie znaleziono wpisu grafiku.' }

  const { error: clearError } = await supabase
    .from('shift_roster')
    .update({ is_shift_lead: false })
    .eq('organization_id', orgId)
    .eq('shift_definition_id', target.shift_definition_id)
    .eq('shift_date', target.shift_date)
    .eq('is_shift_lead', true)
  if (clearError) return failure('[SHIFT_LEAD_CLEAR_FAIL]', clearError)

  const { error } = await supabase.from('shift_roster').update({ is_shift_lead: true }).eq('organization_id', orgId).eq('id', rosterId)
  if (error) return failure('[SHIFT_LEAD_SET_FAIL]', error)

  revalidatePath('/admin/shifts')
  return { success: true }
}
