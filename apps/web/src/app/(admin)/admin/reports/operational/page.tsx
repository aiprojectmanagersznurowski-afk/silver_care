import {
  OperationalReportsListScreen,
  type OperationalReportsListSearchParams,
} from '@/components/reports/OperationalReportsListScreen'

export const dynamic = 'force-dynamic'

export default function AdminOperationalReportsPage({
  searchParams,
}: {
  searchParams: Promise<OperationalReportsListSearchParams>
}) {
  return <OperationalReportsListScreen surface="admin" searchParams={searchParams} />
}
