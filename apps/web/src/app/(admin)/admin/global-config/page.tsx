export const dynamic = 'force-dynamic'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { GlobalConfigDiagnosticsCard } from '@/components/admin/GlobalConfigDiagnosticsCard'
import { GlobalConfigFormClient } from '@/components/admin/GlobalConfigFormClient'
import { PageHeader, PageHeaderNotice } from '@/components/patterns/PageHeader'
import { getAppRole } from '@/lib/auth/app-role'
import { staffMfaSatisfied } from '@/lib/auth/staff-mfa'
import { isImpersonationSessionActive } from '@/lib/impersonation-guards'
import {
  getPlatformAiDiagnostics,
  type PlatformAiConfigRecord,
  type SttProvider,
} from '@/lib/platform-ai-config'
import { getCurrentUser } from '@/lib/supabase/current-user'
import { createClient } from '@/lib/supabase/server'

export default async function GlobalConfigPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const role = getAppRole(user)
  if (role !== 'super_admin') {
    redirect('/admin')
  }

  const cookieStore = await cookies()
  const isImpersonating = isImpersonationSessionActive(cookieStore, user)
  const supabase = await createClient()
  const [assuranceResult, factorsResult] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ])

  const mfaSatisfied = await staffMfaSatisfied(supabase, assuranceResult.data?.currentLevel)
  const needsMfaVerification = Boolean(factorsResult.data?.totp?.length)

  const { data: row, error } = await supabase
    .from('platform_ai_config')
    .select('*')
    .eq('id', true)
    .maybeSingle()

  const initialConfig: PlatformAiConfigRecord | null = row
    ? {
        sttProvider: row.stt_provider as SttProvider,
        autoFallbackEnabled: row.auto_fallback_enabled,
        updatedBy: row.updated_by,
        updatedAt: row.updated_at,
      }
    : null

  const diagnostics = getPlatformAiDiagnostics()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Konfiguracja globalna"
        description="Przełącznik dostawcy transkrypcji STT (UpCloud lub Groq), automatyczny fallback do Groq oraz diagnostyka bezpiecznej redakcji."
        actions={isImpersonating ? <PageHeaderNotice>Tryb podglądu — edycja zablokowana</PageHeaderNotice> : undefined}
      />

      <GlobalConfigFormClient
        initialConfig={initialConfig}
        isImpersonating={isImpersonating}
        mfaSatisfied={mfaSatisfied}
        needsMfaVerification={needsMfaVerification}
        loadError={error ? 'Nie udało się odczytać rekordu platform_ai_config z bazy danych.' : null}
      />

      <GlobalConfigDiagnosticsCard diagnostics={diagnostics} disabled={isImpersonating || !mfaSatisfied} />
    </div>
  )
}
