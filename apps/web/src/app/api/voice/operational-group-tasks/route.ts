import { NextResponse } from 'next/server'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import { withAuth } from '@/lib/api-auth'

const UUID_REGEX = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export const POST = withAuth(async (request, { supabase }) => {
  const input = await request.json().catch(() => null)
  if (
    typeof input?.taskId !== 'string' || !UUID_REGEX.test(input.taskId)
    || (input?.status !== 'IN_PROGRESS' && input?.status !== 'DONE')
  ) {
    return NextResponse.json({ error: 'Nieprawidłowe dane zadania.' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('update_operational_group_task_status', {
    p_task_id: input.taskId,
    p_status: input.status,
  })

  if (error?.code === '42501') {
    return NextResponse.json({ error: 'Brak uprawnień do tego zadania grupy.' }, { status: 403 })
  }
  if (error) {
    return NextResponse.json({ error: 'Nie udało się zaktualizować statusu zadania.' }, { status: 400 })
  }

  return NextResponse.json({ task: data })
}, {
  roles: ['org_admin', 'nurse'],
  requireOrganization: true,
  blockImpersonation: true,
  requiredFeature: OPERATIONAL_REPORT_ENGINE.moduleKey,
})
