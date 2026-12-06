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
import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/types/database.types'
import { ApproveOperationalReport } from './ApproveOperationalReport'
import {
  OperationalReportActionsSection,
  type ReportGroupTaskSummary,
  type ReportProposalItem,
} from './OperationalReportActionsSection'
import { OperationalReportsGateFallback } from './OperationalReportsGateFallback'

const dateTimeFormatter = new Intl.DateTimeFormat('pl-PL', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Warsaw',
})

const SECTION_LABELS = {
  events: 'Zdarzenia',
  locations: 'Miejsca',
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

  const [proposalsRes, groupsRes, tasksRes] = await Promise.all([
    access.supabase.rpc('sync_operational_report_proposals', { p_report_id: report.id }),
    access.supabase
      .from('operational_task_groups')
      .select('id, name, archived_at')
      .eq('organization_id', access.orgId)
      .order('name'),
    access.supabase
      .from('operational_group_tasks')
      .select('id, proposal_id, group_id, status, claimed_by, completed_by')
      .eq('organization_id', access.orgId)
      .eq('source_report_id', report.id),
  ])

  const allGroups = groupsRes.data ?? []
  const activeGroups = allGroups.filter((g) => !g.archived_at).map(({ id, name }) => ({ id, name }))
  const groupNames = new Map(allGroups.map((g) => [g.id, g.name]))
  const assigneeIds = new Set(
    (tasksRes.data ?? []).flatMap((t) => [t.completed_by, t.claimed_by].filter((v): v is string => Boolean(v))),
  )
  const userEmails = new Map<string, string>()
  if (assigneeIds.size > 0) {
    const { data: userList } = await createAdminClient().auth.admin.listUsers()
    for (const u of userList?.users ?? []) {
      if (assigneeIds.has(u.id) && u.email) userEmails.set(u.id, u.email)
    }
  }

  const tasksByProposal: Record<string, ReportGroupTaskSummary> = {}
  for (const t of tasksRes.data ?? []) {
    const actorId = t.completed_by ?? t.claimed_by
    tasksByProposal[t.proposal_id] = {
      id: t.id,
      proposal_id: t.proposal_id,
      group_id: t.group_id,
      group_name: groupNames.get(t.group_id) ?? 'Grupa',
      status: t.status,
      assignee_label: actorId ? userEmails.get(actorId) ?? null : null,
    }
  }

  const proposals: ReportProposalItem[] = (proposalsRes.data ?? []).map((p) => ({
    id: p.id,
    edited_text: p.edited_text,
    target_group_id: p.target_group_id,
    status: p.status,
  }))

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
            <section className="space-y-5" aria-label="Treść raportu">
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

              <OperationalReportActionsSection
                reportId={report.id}
                contentVersion={report.content_version}
                requiresRegeneration={report.requires_regeneration}
                canDecide={access.role === 'org_admin'}
                proposals={proposals}
                activeGroups={activeGroups}
                tasksByProposal={tasksByProposal}
              />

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
