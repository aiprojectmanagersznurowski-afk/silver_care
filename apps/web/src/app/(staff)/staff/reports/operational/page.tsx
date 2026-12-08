import {
  OperationalReportsListScreen,
  type OperationalReportsListSearchParams,
} from '@/components/reports/OperationalReportsListScreen'

export const dynamic = 'force-dynamic'

export default function StaffOperationalReportsPage({
  searchParams,
}: {
  searchParams: Promise<OperationalReportsListSearchParams>
}) {
  return <OperationalReportsListScreen surface="staff" searchParams={searchParams} />
}
