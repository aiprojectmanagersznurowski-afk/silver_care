'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface CategoryDefaultGroupItem {
  category_code: string
  category_label: string
  default_group_id: string | null
}

export interface ActiveTaskGroupOption {
  id: string
  name: string
}

export function CategoryDefaultGroupsCard({
  categories,
  groups,
}: {
  categories: CategoryDefaultGroupItem[]
  groups: ActiveTaskGroupOption[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const updateDefaultGroup = (categoryCode: string, groupId: string) => {
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-task-groups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'set_default_group',
          categoryCode,
          groupId: groupId || null,
        }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się zapisać domyślnej grupy.')
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <TableCard
        title="Domyślne grupy dla kategorii raportów"
        description="Wybrana aktywna grupa jest wstępnie podstawiana przy tworzeniu zadań z działań raportu."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kategoria</TableHead>
              <TableHead>Domyślna grupa</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.length === 0 && (
              <TableStateRow colSpan={2} state="empty" title="Brak aktywnych kategorii raportów" />
            )}
            {categories.map((cat) => (
              <TableRow key={cat.category_code}>
                <TableCell className="whitespace-normal font-medium">{cat.category_label}</TableCell>
                <TableCell className="whitespace-normal">
                  <NativeSelect
                    aria-label={`Domyślna grupa dla kategorii ${cat.category_label}`}
                    value={cat.default_group_id ?? ''}
                    disabled={pending}
                    onChange={(e) => updateDefaultGroup(cat.category_code, e.target.value)}
                    className="w-full sm:w-64"
                  >
                    <NativeSelectOption value="">Brak domyślnej grupy</NativeSelectOption>
                    {groups.map((group) => (
                      <NativeSelectOption key={group.id} value={group.id}>
                        {group.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  )
}
