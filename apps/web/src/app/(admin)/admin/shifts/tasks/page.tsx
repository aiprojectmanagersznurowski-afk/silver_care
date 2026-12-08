import { ShiftTaskBoard, type ShiftTaskPageProps } from '@/components/shifts/ShiftTaskBoard'

export default function ShiftTasksPage({ searchParams }: Pick<ShiftTaskPageProps, 'searchParams'>) {
  return <ShiftTaskBoard searchParams={searchParams} surface="admin" />
}
