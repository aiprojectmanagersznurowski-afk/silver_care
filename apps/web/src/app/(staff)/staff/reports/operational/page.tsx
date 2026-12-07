import Link from 'next/link'
import { redirect } from 'next/navigation'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import { FeatureFlagsMfa } from '@/components/admin/FeatureFlagsMfa'
import { FeatureDisabledState } from '@/components/patterns/FeatureDisabledState'
import { ListError } from '@/components/patterns/ListState'
import { PageHeader } from '@/components/patterns/PageHeader'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getAppOrganizationId, getAppRole } from '@/lib/auth/app-role'
import { requireOrgFeature } from '@/lib/feature-flags'
import { getCurrentUser } from '@/lib/supabase/current-user'
import { createClient } from '@/lib/supabase/server'
import { staffMfaSatisfied } from '@/lib/auth/staff-mfa'
import type { Json } from '@/types/database.types'
import { ApproveOperationalReport } from './ApproveOperationalReport'

export const dynamic = 'force-dynamic'

const time = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' })
const rowStatus = (status: string, requiresRegeneration: boolean) => requiresRegeneration
  ? 'Oczekuje na aktualizację' : status === 'APPROVED' ? 'Zatwierdzony' : 'Szkic'
const sectionLabels = { events: 'Zdarzenia', locations: 'Miejsca', action_items: 'Działania', source_quotes: 'Cytaty źródłowe' }

function sectionValues(content: Record<string, Json | undefined>, name: string) {
  const values = content[name]
  if (!Array.isArray(values)) return []
  return values.flatMap((item) => {
    if (typeof item === 'string') return [item]
    if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.quote === 'string') return [item.quote]
    return []
  })
}

export default async function OperationalReportsPage({ searchParams }: { searchParams: Promise<{ report?: string }> }) {
  const user = await getCurrentUser()
  const orgId = getAppOrganizationId(user)
  const role = getAppRole(user)
  if (!orgId || (role !== 'org_admin' && role !== 'nurse')) redirect('/staff')
  const header = <PageHeader title="Raporty operacyjne" back={role === 'org_admin'
    ? { href: '/admin', label: 'Wróć do pulpitu placówki' }
    : { href: '/staff/reports', label: 'Wróć do raportów' }} />
  const feature = await requireOrgFeature(OPERATIONAL_REPORT_ENGINE.moduleKey)
  if (!feature.organizationId) {
    return <div className="space-y-4">{header}<ListError title="Nie udało się sprawdzić dostępności modułu" /></div>
  }
  if (!feature.allowed) return <div className="space-y-4">{header}<FeatureDisabledState /></div>
  const supabase = await createClient()
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assuranceError) {
    return <div className="space-y-4">{header}<ListError title="Nie udało się sprawdzić uwierzytelnienia" /></div>
  }
  if (!await staffMfaSatisfied(supabase, assurance?.currentLevel)) {
    return <div className="space-y-4">{header}<FeatureFlagsMfa needsVerification={assurance?.nextLevel === 'aal2'}
      description="Potwierdź drugi składnik uwierzytelniania, aby sprawdzić raporty operacyjne." /></div>
  }

  const [result, categories] = await Promise.all([
    supabase.from(OPERATIONAL_REPORT_ENGINE.reportResource)
      .select('id, status, requires_regeneration, period_start, period_end, organization_report_configs(category_label)')
      .eq('organization_id', orgId).order('period_end', { ascending: false }).limit(100),
    supabase.from(OPERATIONAL_REPORT_ENGINE.configResource).select('id, category_label, is_enabled')
      .eq('organization_id', orgId).is('archived_at', null).order('category_label'),
  ])
  const { report } = await searchParams
  const selected = result.data?.find(({ id }) => id === report)
  const detail = selected && await supabase.from(OPERATIONAL_REPORT_ENGINE.reportResource)
    .select('content, status, requires_regeneration').eq('id', selected.id).eq('organization_id', orgId).maybeSingle()
  const raw = detail?.data?.content
  const content = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null

  return (
    <div className="space-y-6">
      {header}
      {detail?.error && <ListError title="Nie udało się odczytać raportu" />}
      {selected && content && (
        <section className="space-y-4 rounded-lg border border-border p-4" aria-label="Treść raportu">
          <h2 className="text-base font-semibold">{selected.organization_report_configs?.category_label}</h2>
          {typeof content.summary === 'string' && <p className="whitespace-pre-wrap text-sm">{content.summary}</p>}
          {Object.entries(sectionLabels).map(([name, label]) => {
            const values = sectionValues(content, name)
            return values.length > 0 && (
              <div key={name}>
                <h3 className="text-sm font-semibold">{label}</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {[...new Set(values)].map((value) => <li key={value}>{value}</li>)}
                </ul>
              </div>
            )
          })}
          {detail?.data?.status === 'DRAFT' && !detail.data.requires_regeneration && <ApproveOperationalReport reportId={selected.id} />}
        </section>
      )}
      <TableCard title="Wygenerowane raporty">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Kategoria</TableHead><TableHead>Okres</TableHead><TableHead>Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {result.error && <TableStateRow colSpan={3} state="error" title="Nie udało się pobrać raportów" />}
            {!result.error && !result.data?.length && <TableStateRow colSpan={3} state="empty" title="Brak raportów operacyjnych" />}
            {result.data?.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-normal">
                  <div>{row.organization_report_configs?.category_label}</div>
                  <Link href={`?report=${row.id}`} prefetch={false}
                    className="inline-flex min-h-touch min-w-touch items-center font-medium underline">Otwórz raport</Link>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {time.format(new Date(row.period_start))} – {time.format(new Date(row.period_end))}
                </TableCell>
                <TableCell><StatusBadge tone={row.status === 'APPROVED' ? 'brand' : 'neutral'}>
                  {rowStatus(row.status, row.requires_regeneration)}
                </StatusBadge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
      <TableCard title="Kategorie raportów">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Kategoria</TableHead><TableHead>Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {categories.error && <TableStateRow colSpan={2} state="error" title="Nie udało się pobrać kategorii" />}
            {!categories.error && !categories.data?.length && <TableStateRow colSpan={2} state="empty" title="Brak kategorii raportów" />}
            {categories.data?.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="whitespace-normal">{category.category_label}</TableCell>
                <TableCell><StatusBadge tone={category.is_enabled ? 'brand' : 'neutral'}>
                  {category.is_enabled ? 'Włączona' : 'Wyłączona'}
                </StatusBadge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  )
}
