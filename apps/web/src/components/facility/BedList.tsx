'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { BedItem } from './bed-types'
import { BedTableRow } from './BedTableRow'
import { BedRowActions, BedResident, BedStatusBadge, bedDisplayLabel } from './BedRowActions'
import { ViewToggle, GRID_TABLE_OPTIONS } from '@/components/patterns/ViewToggle'
import { ObjectCard, ObjectGrid } from '@/components/patterns/ObjectCard'
import { useViewPreference, VIEW_PREFERENCE_KEYS } from '@/hooks/use-view-preference'
import { TableCard } from '@/components/patterns/TableCard'
import { ListEmpty, ListError, ListLoading } from '@/components/patterns/ListState'
import { errorCodeForLog } from '@/lib/log-safe'

interface BedListProps {
  roomId: string
  roomNumber?: string
  floor?: string
  onUpdate: () => void
}

export default function BedList({ roomId, roomNumber, floor, onUpdate }: BedListProps) {
  const [beds, setBeds] = useState<BedItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [viewMode, setViewMode] = useViewPreference(VIEW_PREFERENCE_KEYS.beds, 'table', ['table', 'grid'] as const)
  const [unassignTarget, setUnassignTarget] = useState<{
    bedId: string
    residentId: string
    residentName: string
  } | null>(null)
  const [isUnassigning, setIsUnassigning] = useState(false)

  const fetchBeds = async () => {
    try {
      setIsLoading(true)
      const res = await fetch(`/api/facility/beds?roomId=${roomId}`)
      setLoadFailed(!res.ok)
      if (res.ok) {
        const data = await res.json()
        setBeds(data.beds || [])
      }
    } catch (error) {
      setLoadFailed(true)
      console.error('[BED_LIST] load_failed', errorCodeForLog(error))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchBeds())
  }, [roomId])

  const handleDeactivate = async (bedId: string, is_active: boolean) => {
    try {
      const res = await fetch('/api/facility/beds/deactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bed_id: bedId, is_active }),
      })
      if (res.ok) {
        toast.success(is_active ? 'Łóżko zostało aktywowane' : 'Łóżko zostało dezaktywowane')
        fetchBeds()
        onUpdate()
      } else {
        const data = await res.json()
        toast.error(data.error || 'Nie udało się zmienić statusu łóżka')
      }
    } catch (error) {
      console.error('[BED_LIST] status_change_failed', errorCodeForLog(error))
      toast.error('Wystąpił błąd połączenia z serwerem')
    }
  }

  const executeUnassign = async () => {
    if (!unassignTarget) return
    setIsUnassigning(true)
    try {
      const res = await fetch('/api/facility/beds/unassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bed_id: unassignTarget.bedId, resident_id: unassignTarget.residentId }),
      })
      if (res.ok) {
        toast.success('Podopieczny został pomyślnie wypisany z łóżka')
        setUnassignTarget(null)
        fetchBeds()
        onUpdate()
      } else {
        const data = await res.json()
        toast.error(data.error || 'Nie udało się wypisać podopiecznego')
      }
    } catch (error) {
      console.error('[BED_LIST] unassign_failed', errorCodeForLog(error))
      toast.error('Wystąpił błąd połączenia z serwerem')
    } finally {
      setIsUnassigning(false)
    }
  }

  if (isLoading) {
    return <ListLoading label="Wczytywanie łóżek" rows={2} />
  }

  if (loadFailed) {
    return <ListError description="Nie udało się pobrać listy łóżek tego pokoju. Spróbuj ponownie za chwilę." />
  }

  if (beds.length === 0) {
    return <ListEmpty title="Brak łóżek w tym pokoju" description="Dodaj łóżko w ustawieniach pokoju." />
  }

  const refresh = () => {
    fetchBeds()
    onUpdate()
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <ViewToggle value={viewMode} onChange={setViewMode} options={GRID_TABLE_OPTIONS} />
      </div>
      {viewMode === 'grid' ? (
        <ObjectGrid>
          {beds.map((bed) => (
            <ObjectCard
              key={bed.id}
              title={bedDisplayLabel(bed)}
              badges={<BedStatusBadge bed={bed} />}
              meta={[{ label: 'Podopieczny', value: <BedResident bed={bed} /> }]}
              actions={<BedRowActions bed={bed} roomNumber={roomNumber} floor={floor} onDeactivate={handleDeactivate} onUnassignClick={setUnassignTarget} onRefresh={refresh} />}
            />
          ))}
        </ObjectGrid>
      ) : (
      <div data-testid="beds-table">
      <TableCard>
        <Table>
          <TableHeader className="bg-muted/50 font-semibold text-muted-foreground">
            <TableRow>
              <TableHead className="w-[120px]">Łóżko</TableHead>
              <TableHead className="w-[100px]">Status</TableHead>
              <TableHead>Podopieczny</TableHead>
              <TableHead className="text-right">Akcje</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {beds.map((bed) => (
              <BedTableRow
                key={bed.id}
                bed={bed}
                roomNumber={roomNumber}
                floor={floor}
                onDeactivate={handleDeactivate}
                onUnassignClick={setUnassignTarget}
                onRefresh={refresh}
              />
            ))}
          </TableBody>
        </Table>
      </TableCard>
      </div>
      )}

      <ConfirmDialog
        open={!!unassignTarget}
        onOpenChange={(open) => { if (!open) setUnassignTarget(null) }}
        title="Wypisanie podopiecznego z łóżka"
        description={unassignTarget ? `Czy na pewno chcesz wypisać podopiecznego (${unassignTarget.residentName}) z tego łóżka? Miejsce w pokoju zostanie natychmiast zwolnione.` : undefined}
        confirmLabel="Wypisz z łóżka"
        cancelLabel="Anuluj"
        variant="destructive"
        loading={isUnassigning}
        onConfirm={executeUnassign}
      />
    </>
  )
}
