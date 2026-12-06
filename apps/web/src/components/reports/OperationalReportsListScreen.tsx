import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FileText } from 'lucide-react'
import { PageHeader } from '@/components/patterns/PageHeader'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  OPERATIONAL_REPORTS_PAGE_SIZE,
  type OperationalReportSurface,
  fetchOperationalReportsList,
  isValidUuid,
  operationalReportStatusLabel,
  operationalReportsBackTarget,
  operationalReportsBasePath,
  parseStatusFilter,
  requireOperationalReportsAccess,
} from '@/lib/reports/operational-reports'
import { OperationalReportsGateFallback } from './OperationalReportsGateFallback'
import { OperationalReportsPagination } from './OperationalReportsPagination'
import { OperationalReportsToolbar } from './OperationalReportsToolbar'

const dateTimeFormatter = new Intl.DateTimeFormat('pl-PL', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Warsaw',
})

export interface OperationalReportsListSearchParams {
  status?: string
  category?: string
  q?: string
  page?: string
  report?: string
}

export async function OperationalReportsListScreen({
  surface,
  searchParams,
}: {
  surface: OperationalReportSurface
  searchParams: Promise<OperationalReportsListSearchParams>
}) {
  const basePath = operationalReportsBasePath(surface)
  const back = operationalReportsBackTarget(surface)
  const access = await requireOperationalReportsAccess(surface)
  if (!access.ok) return <OperationalReportsGateFallback failure={access} back={back} />

  const resolvedParams = await searchParams
  if (resolvedParams.report && isValidUuid(resolvedParams.report)) {
    redirect(`${basePath}/${resolvedParams.report}`)
  }

  const status = parseStatusFilter(resolvedParams.status)
  const category = resolvedParams.category?.trim() || 'all'
  const q = resolvedParams.q?.trim() || ''
  const page = Number(resolvedParams.page ?? '1') || 1

  const { reports, total, error, categories, page: safePage } = await fetchOperationalReportsList({
    supabase: access.supabase,
    orgId: access.orgId,
    status,
    category,
    q,
    page,
  })

  const hasFilters = status !== 'all' || category !== 'all' || q.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Raporty operacyjne"
        description="Lista wygenerowanych raportów placówki. Wybierz raport, aby przejrzeć treść i działania."
        back={back}
      />

      <TableCard
        title="Wygenerowane raporty"
        icon={<FileText aria-hidden="true" />}
        toolbar={
          <OperationalReportsToolbar
            status={status}
            category={category}
            q={q}
            categories={categories}
          />
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kategoria</TableHead>
              <TableHead>Okres</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && <TableStateRow colSpan={3} state="error" title="Nie udało się pobrać raportów" />}
            {!error && reports.length === 0 && (
              <TableStateRow
                colSpan={3}
                state="empty"
                title={hasFilters ? 'Brak raportów spełniających kryteria' : 'Brak raportów operacyjnych'}
                description={hasFilters ? 'Zmień filtry lub wyczyść wyszukiwanie.' : undefined}
              />
            )}
            {reports.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-normal">
                  <div className="font-medium text-foreground">
                    {row.organization_report_configs?.category_label ?? row.category_code}
                  </div>
                  <Link
                    href={`${basePath}/${row.id}`}
                    prefetch={false}
                    className="inline-flex min-h-touch min-w-touch items-center text-sm font-medium underline"
                  >
                    Otwórz raport
                  </Link>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {dateTimeFormatter.format(new Date(row.period_start))} –{' '}
                  {dateTimeFormatter.format(new Date(row.period_end))}
                </TableCell>
                <TableCell>
                  <StatusBadge tone={row.status === 'APPROVED' && !row.requires_regeneration ? 'brand' : 'neutral'}>
                    {operationalReportStatusLabel(row.status, row.requires_regeneration)}
                  </StatusBadge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <OperationalReportsPagination
          total={total}
          page={safePage}
          pageSize={OPERATIONAL_REPORTS_PAGE_SIZE}
        />
      </TableCard>
    </div>
  )
}
