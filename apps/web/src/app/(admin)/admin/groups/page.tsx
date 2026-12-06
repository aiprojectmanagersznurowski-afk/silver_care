import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/patterns/PageHeader'
import { OperationalReportsGateFallback } from '@/components/reports/OperationalReportsGateFallback'
import { OperationalTaskGroupsPanel } from '@/components/reports/OperationalTaskGroupsPanel'
import { requireOperationalReportsAccess } from '@/lib/reports/operational-reports'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export default async function AdminOperationalTaskGroupsPage() {
  const back = { href: '/admin', label: 'Wróć do pulpitu placówki' }
  const access = await requireOperationalReportsAccess('admin')
  if (!access.ok) return <OperationalReportsGateFallback failure={access} back={back} title="Grupy zadaniowe" />
  if (access.role !== 'org_admin') redirect('/staff')

  const [groupsRes, membersRes, usersRes] = await Promise.all([
    access.supabase
      .from('operational_task_groups')
      .select('id, name, archived_at')
      .eq('organization_id', access.orgId)
      .order('archived_at', { nullsFirst: true })
      .order('name'),
    access.supabase
      .from('operational_task_group_members')
      .select('group_id, user_id')
      .eq('organization_id', access.orgId),
    createAdminClient().auth.admin.listUsers(),
  ])

  const staff = (usersRes.data?.users ?? [])
    .filter(
      (u) =>
        u.app_metadata?.organization_id === access.orgId
        && (u.app_metadata?.role === 'nurse' || u.app_metadata?.role === 'org_admin'),
    )
    .map((u) => ({
      id: u.id,
      email: u.email ?? u.id,
      role: String(u.app_metadata?.role ?? 'nurse'),
    }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grupy zadaniowe"
        description="Twórz grupy (np. kuchnia, dział techniczny) i przypisuj personel do kolejek zadań."
        back={back}
      />
      <OperationalTaskGroupsPanel
        groups={groupsRes.data ?? []}
        staff={staff}
        members={membersRes.data ?? []}
      />
    </div>
  )
}
