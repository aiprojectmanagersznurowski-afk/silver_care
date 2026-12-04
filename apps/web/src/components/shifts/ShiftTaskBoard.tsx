import type { ReactNode } from 'react'
import { SHIFT_POLICY, SHIFT_TASK_POLICY } from '@silvercare/contracts/src/generated/facility'
import { requireOrgFeature } from '@/lib/feature-flags'
import { FeatureDisabledState } from '@/components/patterns/FeatureDisabledState'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/current-user'
import { getAppOrganizationId, getAppRole } from '@/lib/auth/app-role'
import { PageHeader } from '@/components/patterns/PageHeader'
import { ListEmpty, ListError } from '@/components/patterns/ListState'
import { Input } from '@/components/ui/input'
import { Button, buttonVariants } from '@/components/ui/button'
import { ShiftTaskDialog, ShiftTaskForm } from '@/components/shifts/ShiftTaskForm'
import { ShiftPlanApproval } from '@/components/shifts/ShiftPlanApproval'
import { ShiftHandoverReview } from '@/components/shifts/ShiftHandoverReview'
import { ShiftTaskGroups } from '@/components/shifts/ShiftTaskGroups'
import { formatDayLabel, normalizeDateParam, shiftDay } from '@/lib/shifts/roster-week'
import { formatShiftRange, trimSeconds } from '@/lib/shifts/shift-definitions'
import { loadShiftTaskData } from '@/lib/shifts/shift-tasks-data'
import { loadShiftTaskVoiceEvidence, type ShiftTaskVoiceEvidence } from '@/lib/shifts/shift-task-voice-evidence'
import { FeatureFlagsMfa } from '@/components/admin/FeatureFlagsMfa'
import { groupTasks, normalizeGroupParam, type TaskGroupMode } from '@/lib/shifts/shift-tasks-view'

const navClass = 'inline-flex min-h-touch items-center rounded-lg border border-input px-3 text-sm hover:bg-muted'
const activeClass = 'inline-flex min-h-touch items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground'

type BoardView = TaskGroupMode | typeof SHIFT_TASK_POLICY.board.defaultView
type Filters = { shift?: string; date?: string; group?: string; mine?: string; closure?: string; auditPage?: string }
type SearchParams = Promise<Filters & { resident?: string }>

export type ShiftTaskPageProps = { searchParams: SearchParams; surface?: 'admin' | 'staff' }

/** Zadania zmiany (NUR-TASKS, SC-NUR-13/15): personel opiekuńczy i kierownik placówki; bliscy nie mają dostępu (RLS). */
export async function ShiftTaskBoard({ searchParams, surface = 'staff' }: ShiftTaskPageProps) {
  const adminSurface = surface === 'admin'
  const user = await getCurrentUser()
  const role = getAppRole(user)
  const organizationId = getAppOrganizationId(user)
  if (!user || !organizationId || (role !== 'org_admin' && (adminSurface || role !== 'nurse'))) redirect('/')
  if (!(await requireOrgFeature('module_shift_tasks')).allowed) return <FeatureDisabledState />

  const params = await searchParams
  const board = SHIFT_TASK_POLICY.board
  const group = board.defaultView === params.group || !params.group ? board.defaultView : normalizeGroupParam(params.group)
  const mine = !adminSurface && params.mine === board.mineFilter
  const auditPage = Number(params.auditPage)
  const historyPage = Number.isSafeInteger(auditPage) && auditPage > 0 && auditPage < 1000 ? auditPage : 1
  const supabase = await createClient()

  const { data: defs, error } = await supabase
    .from('shift_definitions')
    .select('id, name, code, start_time, end_time')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .order('order_index', { ascending: true })
  const shifts = defs ?? []
  const now = new Date()
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: SHIFT_POLICY.timezone, hour: '2-digit',
    minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now)
  const runningShift = shifts.find(({ start_time: start, end_time: end }) =>
    start < end ? start <= time && time < end : start <= time || time < end)
  const shift = shifts.find((s) => s.code === params.shift) ?? runningShift ?? (adminSurface ? undefined : shifts[0])
  const today = normalizeDateParam(undefined, now)
  const date = !params.date && shift && shift.end_time <= shift.start_time && time < shift.end_time
    ? shiftDay(today, -1) : normalizeDateParam(params.date, now)

  const qs = (over: Filters) => {
    const query = new URLSearchParams({ shift: over.shift ?? shift?.code ?? '', date: over.date ?? date, group: over.group ?? group })
    if (!adminSurface && (over.mine ?? params.mine) === board.mineFilter) query.set('mine', board.mineFilter)
    if (adminSurface && typeof params.resident === 'string') query.set('resident', params.resident)
    if (over.closure === '1') query.set('closure', '1')
    if (over.auditPage) query.set('auditPage', over.auditPage)
    return `?${query}`
  }

  const dayLabel = adminSurface ? `${formatDayLabel(date)}.${date.slice(0, 4)}` : formatDayLabel(date)
  const description = shift
    ? `${dayLabel} · ${shift.name}, ${formatShiftRange(trimSeconds(shift.start_time), trimSeconds(shift.end_time))}`
    : undefined
  const navigation = shifts.length > 0 && (
    <nav className="flex flex-wrap gap-2" aria-label="Wybór zmiany i dnia">
      {shifts.map((s) => (
        <Link key={s.id} href={qs({ shift: s.code })} aria-current={s.id === shift?.id ? 'true' : undefined}
          className={s.id === shift?.id ? activeClass : navClass}>{s.name}</Link>
      ))}
      <Link href={qs({ date: shiftDay(date, -1) })} className={navClass}>Poprzedni dzień</Link>
      <Link href={qs({ date: shiftDay(date, 1) })} className={navClass}>Następny dzień</Link>
      {adminSurface && (
        <form className="flex flex-wrap items-center gap-2">
          {shift && <input type="hidden" name="shift" value={shift.code} />}
          <input type="hidden" name="group" value={group} />
          {params.resident && <input type="hidden" name="resident" value={params.resident} />}
          <Input key={date} type="date" name="date" defaultValue={date} aria-label="Dzień zmiany" className="w-auto min-h-touch" required />
          <Button type="submit" variant="outline" className="min-h-touch min-w-touch">Pokaż dzień</Button>
        </form>
      )}
      {shift && (
        <>
          <Link href={qs({ group: board.defaultView, mine: board.defaultFilter })} aria-current={group === board.defaultView && !mine ? 'page' : undefined} className={group === board.defaultView && !mine ? activeClass : navClass}>Wszystkie zadania</Link>
          {!adminSurface && <Link href={qs({ mine: board.mineFilter })} aria-current={mine ? 'page' : undefined} className={mine ? activeClass : navClass}>Moje zadania</Link>}
          <Link href={qs({ group: 'room' })} className={group === 'room' ? activeClass : navClass}>Według pokoi</Link>
          <Link href={qs({ group: 'resident' })} className={group === 'resident' ? activeClass : navClass}>Według podopiecznych</Link>
          <Link href={qs({ group: 'assignee' })} className={group === 'assignee' ? activeClass : navClass}>Według pracowników</Link>
        </>
      )}
    </nav>
  )

  return (
    <div className="space-y-6 sm:space-y-8">
      {error || !shift || !description ? (
        <>
          <PageHeader title="Zadania zmiany" description={description} />
          {navigation}
          {error ? <ListError title="Nie udało się wczytać zmian" /> : (
            <ListEmpty title={adminSurface ? 'Brak aktywnej zmiany' : 'Brak zdefiniowanych zmian'}
              description={adminSurface && shifts.length ? 'Wybierz dzień i zmianę, aby zobaczyć zadania.' : 'Skonfiguruj zmiany w sekcji „Zmiany i grafik”.'}
              action={adminSurface && <Link href="/admin/shifts" className={buttonVariants({ variant: 'outline', className: 'min-h-touch min-w-touch' })}>Zmiany i grafik</Link>} />
          )}
        </>
      ) : (
        <TasksSection organizationId={organizationId} userId={user.id} shiftId={shift.id} shiftCode={shift.code}
          date={date} group={group} mine={mine} isAdmin={role === 'org_admin'} adminSurface={adminSurface}
          targets={shifts.map((s) => ({ id: s.id, name: s.name }))} residentParam={params.resident}
          closure={params.closure === '1'} historyPage={historyPage} qs={qs} description={description} navigation={navigation} />
      )}
    </div>
  )
}

interface TasksSectionProps {
  organizationId: string
  userId: string
  shiftId: string
  shiftCode: string
  date: string
  group: BoardView
  mine: boolean
  closure: boolean
  historyPage: number
  qs: (over: Filters) => string
  isAdmin: boolean
  adminSurface: boolean
  description: string
  navigation: ReactNode
  targets: { id: string; name: string }[]
  /** Podopieczny z karty („Dodaj zadanie”, SC-ADM-21); przyjmowany tylko, gdy jest na liście wyboru tej placówki. */
  residentParam?: string
}

async function TasksSection({
  organizationId, userId, shiftId, shiftCode, date, group, mine, isAdmin, adminSurface, description, navigation,
  targets, residentParam, closure, historyPage, qs,
}: TasksSectionProps) {
  const supabase = await createClient()
  const { data: roster } = isAdmin ? { data: { is_shift_lead: true } } : await supabase.from('shift_roster')
    .select('is_shift_lead').eq('organization_id', organizationId).eq('shift_definition_id', shiftId)
    .eq('shift_date', date).eq('user_id', userId).maybeSingle()
  const unavailable = (state: ReactNode) => (
    <>
      <PageHeader title="Zadania zmiany" description={description} />
      {navigation}
      {state}
    </>
  )
  if (!roster) return unavailable(<ListEmpty title="Brak dostępu do zadań tej zmiany" description="Wybierz zmianę, na której jesteś w grafiku." />)
  const [data, approvalsRes] = await Promise.all([
    loadShiftTaskData(supabase, shiftId, date),
    supabase.rpc('get_shift_plan_status', { p_shift: shiftId, p_date: date }).maybeSingle(),
  ])
  if (data.unavailable || approvalsRes.error) return unavailable(<ListError title="Nie udało się wczytać zadań i planu zmiany" />)
  const { tasks, taskVersions, carriedOut, options, assignees } = data
  const canSettle = roster.is_shift_lead
  const approval = approvalsRes.data
  const stale = approval?.stale ?? false

  const voice = canSettle && tasks.some(({ status }) => status === 'TODO')
    ? await loadShiftTaskVoiceEvidence(supabase, organizationId, shiftId, date)
    : { rows: [] }
  const evidenceByTask = new Map<string, ShiftTaskVoiceEvidence[]>()
  for (const evidence of voice.rows) {
    if (taskVersions.get(evidence.task_id) !== evidence.task_updated_at) continue
    const entries = evidenceByTask.get(evidence.task_id) ?? []
    entries.push(evidence)
    evidenceByTask.set(evidence.task_id, entries)
  }
  const filtered = mine ? tasks.filter((task) => task.assigneeUserId === userId) : tasks
  const showResident = group === SHIFT_TASK_POLICY.board.defaultView
  const grouped = groupTasks(filtered, showResident ? 'room' : group, carriedOut)
  const allTasks = grouped.flatMap((entry) => entry.tasks)
  const emptyTitle = mine ? 'Brak zadań przypisanych do Ciebie' : 'Brak zadań na tę zmianę'
  const groups = (showResident && allTasks.length > 0) || (adminSurface && !allTasks.length)
    ? [{ key: 'all', label: mine ? 'Moje zadania' : 'Wszystkie zadania', tasks: allTasks }] : grouped
  const boardHref = adminSurface ? '/admin/shifts/tasks' : '/staff/shift-tasks'
  const printPath = adminSurface ? `${boardHref}/print` : '/staff/shift-plan/print'
  const printQuery = new URLSearchParams({ shift: shiftCode, date, groupBy: group === 'resident' ? group : 'room' })
  if (adminSurface) printQuery.set('group', group)
  const printHref = canSettle && approval && !stale ? `${printPath}?${printQuery}` : null
  const defaultResidentId = options.find((option) => option.id === residentParam)?.id
  const formKey = `${shiftId}/${date}/${defaultResidentId ?? ''}`
  const formProps = { shiftDefinitionId: shiftId, shiftDate: date, residents: options, defaultResidentId }

  return (
    <>
      <PageHeader title="Zadania zmiany" description={description} actions={adminSurface && (
        <ShiftTaskDialog key={formKey} {...formProps} assignees={assignees} context={description} />
      )} />
      {navigation}
      <ShiftPlanApproval shiftDefinitionId={shiftId} shiftDate={date} version={approval?.version ?? null} stale={stale} canApprove={canSettle} printHref={printHref} />
      {voice.mfa && <FeatureFlagsMfa needsVerification={voice.mfa.needsVerification}
        description="Potwierdź drugi składnik uwierzytelniania, aby sprawdzić podpowiedzi z nagrań." />}
      {voice.unavailable && <ListError title="Nie udało się wczytać podpowiedzi z nagrań" />}
      {canSettle && (
        <Link className={navClass} href={`${qs({ closure: '1' })}#zamkniecie-zmiany`}>Zamknięcie zmiany</Link>
      )}
      {!adminSurface && <ShiftTaskForm key={formKey} {...formProps} assignees={canSettle ? assignees : undefined} />}
      {groups.length === 0 ? (
        <ListEmpty title={emptyTitle} />
      ) : (
        <ShiftTaskGroups groups={groups} shiftDate={date} canSettle={canSettle} targets={targets} assignees={assignees}
          evidenceByTask={evidenceByTask} showResident={showResident} emptyTitle={emptyTitle} />
      )}
      {canSettle && closure && (
        <ShiftHandoverReview supabase={supabase} shiftId={shiftId} date={date} tasks={tasks} auditPage={historyPage} boardHref={boardHref}
          shiftCode={shiftCode}
          auditPageHref={(page) => `${qs({ closure: '1', auditPage: String(page) })}#zamkniecie-zmiany`} />
      )}
    </>
  )
}
