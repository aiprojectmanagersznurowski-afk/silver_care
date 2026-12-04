import { ShiftHandoverSource, type ShiftHandoverSourceProps } from '@/components/shifts/ShiftHandoverSource'

export default function ShiftHandoverSourcePage({ searchParams }: Pick<ShiftHandoverSourceProps, 'searchParams'>) {
  return <ShiftHandoverSource searchParams={searchParams} adminSurface />
}
