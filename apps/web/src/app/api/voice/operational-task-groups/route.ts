import { NextResponse } from 'next/server'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import { withAuth } from '@/lib/api-auth'

const UUID_REGEX = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export const POST = withAuth(async (request, { user, supabase }) => {
  const input = await request.json().catch(() => null)
  const orgId = user.organizationId
  if (!orgId || !input || typeof input.action !== 'string') {
    return NextResponse.json({ error: 'Nieprawidłowe żądanie.' }, { status: 400 })
  }

  if (input.action === 'upsert_group') {
    const groupId = typeof input.groupId === 'string' && UUID_REGEX.test(input.groupId) ? input.groupId : null
    const name = typeof input.name === 'string' ? input.name.trim() : null
    const archived = Boolean(input.archived)
    if (!groupId && (!name || name.length > 80)) {
      return NextResponse.json({ error: 'Podaj nazwę grupy (1–80 znaków).' }, { status: 422 })
    }
    const { data, error } = await supabase.rpc('upsert_operational_task_group', {
      p_org_id: orgId,
      p_group_id: groupId ?? undefined,
      p_name: name ?? undefined,
      p_archived: archived,
    })
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'Aktywna grupa o tej nazwie już istnieje.' }, { status: 409 })
    }
    if (error?.code === '42501') {
      return NextResponse.json({ error: 'Brak uprawnień do zarządzania grupą.' }, { status: 403 })
    }
    if (error) {
      return NextResponse.json({ error: 'Nie udało się zapisać grupy.' }, { status: 400 })
    }
    return NextResponse.json({ group: data })
  }

  if (input.action === 'set_member') {
    if (typeof input.groupId !== 'string' || !UUID_REGEX.test(input.groupId)
      || typeof input.userId !== 'string' || !UUID_REGEX.test(input.userId)
      || typeof input.member !== 'boolean') {
      return NextResponse.json({ error: 'Wybierz grupę i członka personelu.' }, { status: 400 })
    }
    const { error } = await supabase.rpc('set_operational_task_group_member', {
      p_org_id: orgId,
      p_group_id: input.groupId,
      p_user_id: input.userId,
      p_member: input.member,
    })
    if (error?.code === '42501') {
      return NextResponse.json({ error: 'Brak uprawnień do zmiany członkostwa.' }, { status: 403 })
    }
    if (error) {
      return NextResponse.json({ error: 'Nie udało się zaktualizować członkostwa.' }, { status: 422 })
    }
    return NextResponse.json({ success: true })
  }

  if (input.action === 'set_default_group') {
    if (typeof input.categoryCode !== 'string' || !input.categoryCode.trim()) {
      return NextResponse.json({ error: 'Wybierz kategorię raportu.' }, { status: 400 })
    }
    const groupId = typeof input.groupId === 'string' && UUID_REGEX.test(input.groupId) ? input.groupId : null
    const { data, error } = await supabase.rpc('set_organization_report_category_default_group', {
      p_org_id: orgId,
      p_category_code: input.categoryCode.trim(),
      p_group_id: groupId ?? undefined,
    })
    if (error?.code === '42501') {
      return NextResponse.json({ error: 'Brak uprawnień do zmiany kategorii.' }, { status: 403 })
    }
    if (error) {
      return NextResponse.json({ error: 'Wybierz aktywną grupę własnej placówki.' }, { status: 422 })
    }
    return NextResponse.json({ config: data })
  }

  return NextResponse.json({ error: 'Nieznana akcja.' }, { status: 400 })
}, {
  roles: ['org_admin'],
  requireOrganization: true,
  blockImpersonation: true,
  requiredFeature: OPERATIONAL_REPORT_ENGINE.moduleKey,
})
