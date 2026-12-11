'use server'

import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAppRole } from '@/lib/auth/app-role'
import { errorCodeForLog } from '@/lib/log-safe'

export interface ImpersonationSession {
  targetAdminId: string
  targetOrgId: string
  targetOrgName: string
  adminEmail: string
  impersonatorId: string
  startedAt: string
}

export async function startImpersonationAction(formData: FormData): Promise<void> {
  const targetAdminId = (formData.get('targetAdminId') as string)?.trim()
  const targetOrgId = (formData.get('targetOrgId') as string)?.trim()
  const targetOrgName = (formData.get('targetOrgName') as string)?.trim()
  const adminEmail = (formData.get('adminEmail') as string)?.trim()

  if (!targetAdminId || !targetOrgId) {
    throw new Error('Brak wymaganych parametrów docelowego administratora.')
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const role = getAppRole(user)
  if (!user || role !== 'super_admin') {
    throw new Error('Odmowa dostępu. Wymagana rola super_admin.')
  }

  // 1. Zapis audytowy w bazie (IMPERSONATE_START)
  const { error: rpcErr } = await supabase.rpc('log_impersonation_start', {
    p_target_admin_id: targetAdminId,
    p_target_org_id: targetOrgId
  })

  if (rpcErr) {
    console.error('[IMPERSONATION] audit_start_failed', errorCodeForLog(rpcErr))
    throw new Error('Błąd rejestracji audytu: ' + rpcErr.message)
  }

  // 2. Utworzenie sesji impersonacji z TTL = 1h (AC2)
  const sessionData: ImpersonationSession = {
    targetAdminId,
    targetOrgId,
    targetOrgName: targetOrgName || 'Placówka',
    adminEmail: adminEmail || '',
    impersonatorId: user.id,
    startedAt: new Date().toISOString()
  }

  const cookieStore = await cookies()
  cookieStore.set('sc_impersonation', JSON.stringify(sessionData), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 3600 // 1 godzina TTL
  })

  redirect('/admin')
}

export async function stopImpersonationAction() {
  const supabase = await createClient()
  const { data: targetOrgId, error } = await supabase.rpc('finish_impersonation')
  if (error) {
    console.warn('[IMPERSONATION_STOP_FAILED]', { code: error.code })
    return { error: 'Nie udało się zakończyć podglądu. Spróbuj ponownie.' }
  }

  const cookieStore = await cookies()
  cookieStore.delete('sc_impersonation')
  redirect(targetOrgId ? `/admin/organizations/${targetOrgId}` : '/admin/organizations')
}
