'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ListPagination } from '@/components/patterns/ListPagination'
import { buildPaginationMeta, getPaginationRange } from '@/lib/pagination'

interface OperationalReportsPaginationProps {
  total: number
  page: number
  pageSize: number
}

export function OperationalReportsPagination({ total, page, pageSize }: OperationalReportsPaginationProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const meta = buildPaginationMeta(total, { page, limit: pageSize })
  const current = Math.min(page, meta.totalPages)
  const { from, to } = getPaginationRange({ page: current, limit: pageSize })

  const goTo = (target: number) => {
    const next = new URLSearchParams(searchParams.toString())
    if (target <= 1) {
      next.delete('page')
    } else {
      next.set('page', String(target))
    }
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  return (
    <ListPagination
      total={total}
      from={from}
      to={Math.min(to, Math.max(0, total - 1))}
      page={current}
      totalPages={meta.totalPages}
      onPrev={() => goTo(current - 1)}
      onNext={() => goTo(current + 1)}
    />
  )
}
