import { OperationalReportDetailScreen } from '@/components/reports/OperationalReportDetailScreen'

export const dynamic = 'force-dynamic'

export default async function AdminOperationalReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <OperationalReportDetailScreen surface="admin" reportId={id} />
}
