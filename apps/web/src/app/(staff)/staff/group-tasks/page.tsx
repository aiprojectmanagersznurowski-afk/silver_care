import { PageHeader } from '@/components/patterns/PageHeader'
import { ListError } from '@/components/patterns/ListState'
import { GroupTasksQueuePanel, type GroupQueueTaskItem } from '@/components/reports/GroupTasksQueuePanel'
import { OperationalReportsGateFallback } from '@/components/reports/OperationalReportsGateFallback'
import { requireOperationalReportsAccess } from '@/lib/reports/operational-reports'

export const dynamic = 'force-dynamic'

export default async function StaffGroupTasksPage() {
  const back = { href: '/staff', label: 'Wróć do listy podopiecznych' }
  const access = await requireOperationalReportsAccess('staff')
  if (!access.ok) return <OperationalReportsGateFallback failure={access} back={back} title="Zadania grup" />

  const [tasksRes, groupsRes] = await Promise.all([
    access.supabase
      .from('operational_group_tasks')
      .select('id, title, status, group_id, source_report_id, created_at')
      .eq('organization_id', access.orgId)
      .order('created_at', { ascending: false }),
    access.supabase
      .from('operational_task_groups')
      .select('id, name')
      .eq('organization_id', access.orgId),
  ])

  const groupNames = new Map((groupsRes.data ?? []).map((g) => [g.id, g.name]))
  const tasks: GroupQueueTaskItem[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status as GroupQueueTaskItem['status'],
    groupName: groupNames.get(t.group_id) ?? 'Grupa',
    sourceReportId: t.source_report_id,
    createdAt: t.created_at,
  }))

  const sourceBasePath = access.role === 'org_admin'
    ? '/admin/reports/operational'
    : '/staff/reports/operational'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Zadania grup"
        description="Zadania przekazane z raportów operacyjnych do grup, których jesteś członkiem."
        back={back}
      />
      {tasksRes.error ? (
        <ListError title="Nie udało się pobrać kolejki zadań" />
      ) : (
        <GroupTasksQueuePanel tasks={tasks} sourceBasePath={sourceBasePath} />
      )}
    </div>
  )
}
