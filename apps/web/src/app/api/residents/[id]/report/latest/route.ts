import { getAppRole } from '@/lib/auth/app-role'
import { assertOrgFeatureForApi } from '@/lib/feature-flags'
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { maskPhysiologicalData } from '@/lib/dashboard';
import { errorCodeForLog } from '@/lib/log-safe';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return NextResponse.json({ error: 'Brak autoryzacji' }, { status: 401 });
    }

    const featureDenied = await assertOrgFeatureForApi(supabase, user, '/api/residents/[id]/report/latest')
    if (featureDenied) return featureDenied

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'Brak identyfikatora podopiecznego' }, { status: 400 });
    }

    const role = getAppRole(user)
    const query = role === 'family' || role === 'legal_guardian'
      ? supabase.rpc('get_family_daily_reports', { p_resident_id: id })
      : supabase.from('daily_reports').select('id, content, status, created_at').eq('resident_id', id)

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[LATEST_DAILY_REPORT] query_failed', error.code);
      return NextResponse.json({ error: 'Błąd podczas pobierania raportu' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ report: null }); // stan 'empty'
    }

    // Usunięcie pól fizjologicznych przed zwróceniem na frontend
    const cleanedContent = maskPhysiologicalData(data.content);

    return NextResponse.json({ 
      report: {
        id: data.id,
        status: data.status,
        created_at: data.created_at,
        content: cleanedContent
      }
    });
  } catch (error: unknown) {
    console.error('[LATEST_DAILY_REPORT] unexpected', errorCodeForLog(error));
    return NextResponse.json({ error: 'Wewnętrzny błąd serwera' }, { status: 500 });
  }
}
