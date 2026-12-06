import { ListEmpty, ListError } from '@/components/patterns/ListState'
import { PageHeader } from '@/components/patterns/PageHeader'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  type OperationalReportSurface,
  fetchOperationalReportDetail,
  operationalReportStatusLabel,
  operationalReportsBasePath,
  requireOperationalReportsAccess,
} from '@/lib/reports/operational-reports'
import type { Json } from '@/types/database.types'
import { ApproveOperationalReport } from './ApproveOperationalReport'
import { OperationalReportsGateFallback } from './OperationalReportsGateFallback'

const dateTimeFormatter = new Intl.DateTimeFormat('pl-PL', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Warsaw',
})

const SECTION_LABELS = {
  events: 'Zdarzenia',
  locations: 'Miejsca',
  action_items: 'Działania',
  source_quotes: 'Cytaty źródłowe',
} as const

function sectionValues(content: Record<string, Json | undefined>, name: string) {
  const values = content[name]
  if (!Array.isArray(values)) return []
  return values.flatMap((item) => {
    if (typeof item === 'string') return [item]
    if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.quote === 'string') return [item.quote]
    return []
  })
}

export async function OperationalReportDetailScreen({
  surface,
  reportId,
}: {
  surface: OperationalReportSurface
  reportId: string
}) {
  const basePath = operationalReportsBasePath(surface)
  const back = { href: basePath, label: 'Wróć do raportów operacyjnych' }
  const access = await requireOperationalReportsAccess(surface)
  if (!access.ok) return <OperationalReportsGateFallback failure={access} back={back} title="Raport operacyjny" />

  const { invalidId, report, error } = await fetchOperationalReportDetail({
    supabase: access.supabase,
    orgId: access.orgId,
    reportId,
  })

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Raport operacyjny" back={back} />
        <ListError title="Nie udało się odczytać raportu" />
      </div>
    )
  }

  if (invalidId || !report) {
    return (
      <div className="space-y-6">
        <PageHeader title="Raport operacyjny" back={back} />
        <ListEmpty
          title="Nie znaleziono raportu"
          description="Raport nie istnieje lub nie masz uprawnień do jego odczytu."
        />
      </div>
    )
  }

  const raw = report.content
  const content = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null
  const categoryLabel = report.organization_report_configs?.category_label ?? 'Raport operacyjny'
  const periodLabel = `${dateTimeFormatter.format(new Date(report.period_start))} – ${dateTimeFormatter.format(new Date(report.period_end))}`

  return (
    <div className="space-y-6">
      <PageHeader
        title={categoryLabel}
        description={periodLabel}
        back={back}
        actions={
          <StatusBadge tone={report.status === 'APPROVED' && !report.requires_regeneration ? 'brand' : 'neutral'}>
            {operationalReportStatusLabel(report.status, report.requires_regeneration)}
          </StatusBadge>
        }
      />

      {content ? (
        <Card>
          <CardHeader>
            <CardTitle><h2>Treść raportu</h2></CardTitle>
            <CardDescription>{periodLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            <section className="space-y-4" aria-label="Treść raportu">
              {typeof content.summary === 'string' && (
                <p className="whitespace-pre-wrap text-sm text-foreground">{content.summary}</p>
              )}
              {Object.entries(SECTION_LABELS).map(([name, label]) => {
                const values = sectionValues(content, name)
                if (values.length === 0) return null
                return (
                  <div key={name} className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-foreground">{label}</h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
                      {[...new Set(values)].map((value) => (
                        <li key={value}>{value}</li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              {report.status === 'DRAFT' && !report.requires_regeneration && (
                <div className="pt-2">
                  <ApproveOperationalReport reportId={report.id} />
                </div>
              )}
            </section>
          </CardContent>
        </Card>
      ) : (
        <ListError title="Nie udało się odczytać treści raportu" />
      )}
    </div>
  )
}
