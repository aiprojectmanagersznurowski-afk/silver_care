'use client'

import {
  Activity,
  BarChart3,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react'
import { FacilityIcon } from '@/components/icons/FacilityIcon'
import Image from 'next/image'
import { Logo } from '@/components/Logo'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import type { EffectiveFeatureFlags } from '@/lib/feature-flags'
import { filterFeatureNavigation, SidebarNav, type SidebarNavGroup } from '@/components/SidebarNav'
import { SidebarAccount } from '@/components/SidebarAccount'
import { roleLabel } from '@/lib/auth/role-labels'
import { useStaffUnansweredMessages } from '@/hooks/useStaffUnansweredMessages'

// Globalne linki Super Admina (zarządzanie całą platformą)
const PLATFORM_GROUP: SidebarNavGroup = {
  label: 'Zarządzanie platformą',
  items: [
    { href: '/admin/organizations', label: 'Placówki', icon: FacilityIcon },
    { href: '/admin/iam', label: 'Uprawnienia (IAM)', icon: ShieldCheck },
    { href: '/admin/system-status', label: 'Status systemu', icon: Activity },
    { href: '/admin/global-config', label: 'Konfiguracja globalna', icon: SlidersHorizontal },
    { href: '/admin/audit', label: 'Rejestr audytowy', icon: ShieldAlert },
  ],
}

// Linki operacyjne placówki (admin placówki albo Super Admin w trybie podglądu)
function facilityGroup(isImpersonating: boolean, unansweredCount = 0): SidebarNavGroup {
  return {
    label: isImpersonating ? 'Operacje placówki (podgląd)' : 'Placówka',
    items: [
      { href: '/admin', label: 'Pulpit placówki', icon: LayoutDashboard, exact: true },
      { href: '/admin/facility', label: 'Struktura placówki', icon: FacilityIcon },
      ...(isImpersonating ? [] : [
        { href: '/admin/shifts', label: 'Zmiany i grafik', icon: CalendarClock, exact: true },
        { href: '/admin/shifts/tasks', label: 'Zadania zmiany', icon: ClipboardList },
        { href: '/admin/reports/operational', label: 'Raporty operacyjne', icon: FileText },
        { href: '/admin/groups', label: 'Grupy zadaniowe', icon: Users },
      ]),
      { href: '/admin/residents', label: 'Podopieczni', icon: Users },
      { href: '/admin/staff', label: 'Personel', icon: UserPlus },
      { href: '/admin/invitations', label: 'Zaproszenia', icon: Mail },
      {
        href: '/admin/messages',
        label: 'Wiadomości',
        icon: MessageSquare,
        badge: unansweredCount > 0 ? unansweredCount : undefined,
      },
      {
        href: '/admin/reports',
        label: 'Analiza',
        icon: TrendingUp,
        children: [
          { href: '/admin/reports/daily', label: 'Dane dzienne', icon: CalendarDays },
          { href: '/admin/reports/statistics', label: 'Statystyka', icon: BarChart3 },
        ],
      },
      { href: '/admin/audit', label: 'Rejestr placówki', icon: ShieldAlert },
      { href: '/admin/settings', label: 'Ustawienia', icon: Settings },
    ],
  }
}

export function AdminSidebar({
  userEmail,
  role,
  isImpersonating = false,
  flags,
}: {
  userEmail: string
  role?: string
  isImpersonating?: boolean
  flags?: EffectiveFeatureFlags | null
}) {
  const showPlatform = role === 'super_admin' && !isImpersonating
  const { unansweredCount } = useStaffUnansweredMessages(!showPlatform && (flags === undefined || Boolean(flags?.module_family_portal)))
  const groups = showPlatform ? [PLATFORM_GROUP] : [facilityGroup(isImpersonating, unansweredCount)]

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/admin" aria-label="Silver Care — strona główna" />}>
              <Image src="/logo-mark.png" alt="" width={32} height={32} className="hidden size-8 object-contain group-data-[collapsible=icon]:block" />
              <Logo width={124} height={36} className="h-7 w-auto object-contain group-data-[collapsible=icon]:hidden" priority />
              <Badge variant="secondary" className="ml-auto group-data-[collapsible=icon]:hidden">{role === 'super_admin' ? 'Platforma' : 'Placówka'}</Badge>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarNav groups={filterFeatureNavigation(groups, flags)} />
      </SidebarContent>
      <SidebarAccount userEmail={userEmail} roleLabel={roleLabel(role)} />
      <SidebarRail />
    </Sidebar>
  )
}
