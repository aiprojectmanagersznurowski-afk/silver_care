import { FeatureFlagsMfa } from '@/components/admin/FeatureFlagsMfa'
import { FeatureDisabledState } from '@/components/patterns/FeatureDisabledState'
import { ListError } from '@/components/patterns/ListState'
import { PageHeader } from '@/components/patterns/PageHeader'
import type { OperationalReportsGateFailure } from '@/lib/reports/operational-reports'

export function OperationalReportsGateFallback({
  failure,
  back,
  title = 'Raporty operacyjne',
}: {
  failure: OperationalReportsGateFailure
  back: { href: string; label: string }
  title?: string
}) {
  return (
    <div className="space-y-4">
      <PageHeader title={title} back={back} />
      {failure.reason === 'feature_error' && <ListError title="Nie udało się sprawdzić dostępności modułu" />}
      {failure.reason === 'feature_disabled' && <FeatureDisabledState />}
      {failure.reason === 'auth_error' && <ListError title="Nie udało się sprawdzić uwierzytelnienia" />}
      {failure.reason === 'mfa_required' && (
        <FeatureFlagsMfa
          needsVerification={failure.needsVerification}
          description="Potwierdź drugi składnik uwierzytelniania, aby sprawdzić raporty operacyjne."
        />
      )}
    </div>
  )
}
