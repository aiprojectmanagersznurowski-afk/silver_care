import { NextResponse } from 'next/server'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import { withAuth } from '@/lib/api-auth'

const UUID_REGEX = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export const POST = withAuth(async (request, { supabase }) => {
  const input = await request.json().catch(() => null)
  if (
    typeof input?.reportId !== 'string' || !UUID_REGEX.test(input.reportId)
    || typeof input?.expectedVersion !== 'number' || !Number.isInteger(input.expectedVersion)
    || !Array.isArray(input?.decisions)
  ) {
    return NextResponse.json({ error: 'Nieprawidłowe dane decyzji nad działaniami.' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('decide_operational_report_proposals', {
    p_report_id: input.reportId,
    p_expected_version: input.expectedVersion,
    p_decisions: input.decisions,
  })

  if (error?.code === '42501') {
    return NextResponse.json({ error: 'Brak dostępu do raportu.' }, { status: 403 })
  }
  if (error?.code === '40001') {
    return NextResponse.json({
      error: 'Raport został zmieniony lub oczekuje na regenerację. Odśwież widok.',
    }, { status: 409 })
  }
  if (error?.code === '22023') {
    const message = error.message.includes('ACTIVE_GROUP_REQUIRED')
      ? 'Wybierz aktywną grupę dla wszystkich wybranych zadań.'
      : error.message.includes('UNSAFE_REPORT_TEXT') || error.message.includes('REPORT_REGISTRY_IDENTIFIER')
        ? 'Treść zadania zawiera niedozwolone dane osobowe lub medyczne.'
        : 'Sprawdź poprawność treści i wybranej grupy.'
    return NextResponse.json({ error: message }, { status: 422 })
  }
  if (error) {
    return NextResponse.json({ error: 'Nie udało się zapisać decyzji.' }, { status: 500 })
  }

  return NextResponse.json({ result: data })
}, {
  roles: ['org_admin'],
  requireOrganization: true,
  blockImpersonation: true,
  requiredFeature: OPERATIONAL_REPORT_ENGINE.moduleKey,
})
