'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { FilterSelect, ListToolbar, SearchField } from '@/components/patterns/ListToolbar'
import { Button } from '@/components/ui/button'
import type { OperationalReportStatusFilter } from '@/lib/reports/operational-reports'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Szkic' },
  { value: 'APPROVED', label: 'Zatwierdzony' },
  { value: 'NEEDS_UPDATE', label: 'Oczekuje na aktualizację' },
]

interface OperationalReportsToolbarProps {
  status: OperationalReportStatusFilter
  category: string
  q: string
  categories: { category_code: string; category_label: string }[]
}

export function OperationalReportsToolbar({ status, category, q, categories }: OperationalReportsToolbarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [state, setState] = useState<{ value: string; syncedQ: string }>({ value: q, syncedQ: q })
  const searchValue = state.syncedQ === q ? state.value : q
  const setSearchValue = (value: string) => setState({ value, syncedQ: q })

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString())
    next.delete('page')
    for (const [key, value] of Object.entries(updates)) {
      if (!value || value === 'all') {
        next.delete(key)
      } else {
        next.set(key, value)
      }
    }
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  useEffect(() => {
    if (searchValue === q) return
    const timer = setTimeout(() => {
      updateParams({ q: searchValue.trim() || null })
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const hasFilters = status !== 'all' || category !== 'all' || q.trim().length > 0

  return (
    <ListToolbar
      end={
        hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-touch min-w-touch"
            onClick={() => {
              setSearchValue('')
              router.replace(pathname, { scroll: false })
            }}
          >
            Wyczyść filtry
          </Button>
        ) : undefined
      }
    >
      <SearchField
        id="operational-reports-search"
        label="Szukaj raportów operacyjnych"
        placeholder="Szukaj po treści lub kategorii..."
        value={searchValue}
        onChange={setSearchValue}
      />
      <FilterSelect
        label="Status"
        name="status"
        value={status}
        allLabel="Wszystkie"
        options={STATUS_OPTIONS}
        onChange={(value) => updateParams({ status: value })}
      />
      <FilterSelect
        label="Kategoria"
        name="category"
        value={category}
        allLabel="Wszystkie"
        options={categories.map((item) => ({ value: item.category_code, label: item.category_label }))}
        onChange={(value) => updateParams({ category: value })}
      />
    </ListToolbar>
  )
}
