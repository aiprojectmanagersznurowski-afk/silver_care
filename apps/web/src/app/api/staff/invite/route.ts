import { assertTargetOrgFeatureForApi } from '@/lib/feature-flags'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isImpersonationSessionActive } from '@/lib/impersonation-guards'
import { renderStaffInviteEmail } from '@/lib/notification-templates'
import { getRequestOrigin } from '@/lib/url-helper'
import { roleLabel } from '@/lib/auth/role-labels'
import { errorCodeForLog } from '@/lib/log-safe'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Brak autoryzacji' }, { status: 401 })
    }

    const cookieStore = await cookies()
    if (isImpersonationSessionActive(cookieStore, user)) {
      return NextResponse.json({ error: 'Operacja niedozwolona w trybie podglądu' }, { status: 403 })
    }

    const appRole = user.app_metadata?.role
    let orgId = user.app_metadata?.organization_id

    if (appRole !== 'org_admin' && appRole !== 'super_admin') {
      return NextResponse.json({ error: 'Brak uprawnień administratora' }, { status: 403 })
    }

    if (!orgId && appRole === 'super_admin') {
      const adminClient = createAdminClient()
      const { data: org } = await adminClient.from('organizations').select('id').limit(1).maybeSingle()
      orgId = org?.id
    }

    if (!orgId) {
      return NextResponse.json({ error: 'Brak przypisania do organizacji' }, { status: 400 })
    }

    const featureDenied = await assertTargetOrgFeatureForApi(supabase, orgId, '/api/staff/invite', user.id)
    if (featureDenied) return featureDenied

    const body = await request.json()
    const { email, role, avatar_url } = body

    if (!email?.trim()) {
      return NextResponse.json({ error: 'Adres e-mail jest wymagany' }, { status: 400 })
    }

    if (role !== 'nurse' && role !== 'org_admin') {
      return NextResponse.json({ error: 'Nieprawidłowa rola' }, { status: 400 })
    }

    const adminClient = createAdminClient()

    const origin = getRequestOrigin(request)
    
    // Tworzymy użytkownika od razu z odpowiednimi metadanymi, aby nie używać updateUserById, 
    // które unieważnia wygenerowany token zaproszenia.
    const { error: createError } = await adminClient.auth.admin.createUser({
      email: email.trim(),
      email_confirm: false,
      app_metadata: {
        role: role,
        organization_id: orgId
      },
      user_metadata: {
        avatar_url: avatar_url || null
      }
    })

    if (createError) {
      // Jeśli użytkownik już istnieje, spróbujmy mimo to wygenerować link 
      // (Supabase na to pozwala dla unconfirmed users lub wyśle magic link)
      if (createError.code !== 'user_already_exists') {
        console.error('[STAFF_INVITE] create_user_failed', errorCodeForLog(createError))
        return NextResponse.json({ error: 'Nie udało się utworzyć konta: ' + createError.message }, { status: 500 })
      }
    }

    // Generujemy link bez wysyłania e-maila
    const { data, error } = await adminClient.auth.admin.generateLink({
      type: 'invite',
      email: email.trim(),
      options: {
        redirectTo: `${origin}/login`
      }
    })

    if (error) {
      console.error('[STAFF_INVITE] invite_failed', errorCodeForLog(error))
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const actionLink = data?.properties?.action_link
    const proxyUrl = actionLink ? `${origin}/accept-invite?url=${encodeURIComponent(actionLink)}` : null

    if (proxyUrl && process.env.EMAIL_PROVIDER_KEY) {
      try {
        let orgName: string | undefined
        if (orgId) {
          const { data: org } = await adminClient
            .from('organizations')
            .select('name')
            .eq('id', orgId)
            .maybeSingle()
          if (org?.name) orgName = org.name
        }

        const emailTemplate = renderStaffInviteEmail({
          inviteUrl: proxyUrl,
          organizationName: orgName,
          roleName: roleLabel(role),
        })

        await fetch('https://send.api.mailtrap.io/api/send', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.EMAIL_PROVIDER_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            to: [{ email: email.trim() }],
            from: { email: 'noreply@silvercare.space', name: 'Silver Care' },
            subject: emailTemplate.subject,
            text: emailTemplate.text,
            html: emailTemplate.html,
          })
        })
      } catch (mailErr) {
        console.error('[STAFF_INVITE] mail_send_failed', errorCodeForLog(mailErr))
      }
    }

    return NextResponse.json({ success: true, url: proxyUrl })
  } catch (error: unknown) {
    console.error('API error: An unexpected error occurred')
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Błąd serwera' }, { status: 500 })
  }
}
