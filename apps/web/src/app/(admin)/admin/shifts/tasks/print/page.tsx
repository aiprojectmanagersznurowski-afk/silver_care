import { ShiftPlanPrint, type ShiftPlanPrintProps } from '@/components/shifts/ShiftPlanPrint'

export default function ShiftPlanPrintPage({ searchParams }: Pick<ShiftPlanPrintProps, 'searchParams'>) {
  return <ShiftPlanPrint searchParams={searchParams} adminSurface />
}
