/**
 * roles.contract.mjs — role, uprawnienia i podstawa prawna dostępu.
 *
 * ŹRÓDŁO PRAWDY. Kod importuje z @silvercare/contracts, nie przepisuje.
 *
 * Kluczowe rozstrzygnięcie (ADR-003): opiekun prawny i członek rodziny to DWIE
 * RÓŻNE ROLE o różnych uprawnieniach. Poprzednia dokumentacja traktowała
 * legal_guardian jako jedną z wartości pola `relationship` obok „córka" i „syn",
 * co zrównywało pokrewieństwo z umocowaniem prawnym. Zgodę na przetwarzanie
 * danych o zdrowiu (art. 9 RODO) może wyrazić wyłącznie sam pensjonariusz albo
 * jego opiekun prawny — nie dowolny krewny.
 */

/** `label` — nazwa biznesowa widoczna w aplikacji (SUP-IAM-PANEL, decyzja Michała 2026-10-26). Aplikacja nie wpisuje nazw ról sama. */
export const ROLES = [
  { id: 'super_admin', label: 'Administrator platformy', scope: 'GLOBAL', desc: 'Operator platformy Silver Care. Zarządza placówkami, nie czyta treści opieki.' },
  { id: 'org_admin', label: 'Kierownik placówki', scope: 'ORGANIZATION', desc: 'Administrator placówki. Zarządza pensjonariuszami, personelem i powiązaniami rodzin.' },
  { id: 'nurse', label: 'Personel opiekuńczy', scope: 'ORGANIZATION', desc: 'Personel opiekuńczy. Tworzy notatki, zatwierdza raporty.' },
  { id: 'legal_guardian', label: 'Opiekun prawny', scope: 'RESIDENT', desc: 'Opiekun prawny. JEDYNA rola po stronie bliskich, która może wyrazić zgodę na przetwarzanie danych o zdrowiu.' },
  { id: 'family', label: 'Członek rodziny', scope: 'RESIDENT', desc: 'Członek rodziny. Odbiorca raportów. NIE może wyrażać ani cofać zgód.' },
];

export const STAFF_ROLES = ['super_admin', 'org_admin', 'nurse'];
export const RELATIVE_ROLES = ['legal_guardian', 'family'];

/** Role wymagające drugiego składnika (NFR-SEC-02). Rodziny świadomie bez MFA. */
export const MFA_REQUIRED_ROLES = ['super_admin', 'org_admin', 'nurse'];

/**
 * Kto może wyrazić zgodę na przetwarzanie danych o zdrowiu (art. 9 RODO).
 * Lista zamknięta i celowo krótka. `family` nie występuje.
 */
export const CONSENT_GRANTORS = ['resident_self', 'legal_guardian'];

/** Cele przetwarzania. Zgoda jest zawsze na CEL, nigdy globalna. */
export const CONSENT_PURPOSES = [
  { id: 'wellness_data_ingest', desc: 'Pobieranie danych behawioralnych z opaski do systemu.', article9: true },
  { id: 'family_report_access', desc: 'Udostępnianie dziennego raportu wskazanym bliskim.', article9: true },
  { id: 'wellness_family_view', desc: 'Prezentacja metryk behawioralnych bliskim (wariant B).', article9: true },
];

/** Podpowiedź głosowa jest wewnętrznym dowodem zgodnym z NUR-TASKS-VOICE-COMPLETION. */
export const SHIFT_TASK_VOICE = {
  resource: 'shift_task_voice_suggestions',
  requiredAal: 'aal2',
  requiredFeatures: ['module_voice_and_reports', 'module_shift_tasks'],
  maxQuoteLength: 300,
  evidenceKinds: ['COMPLETED', 'NOT_COMPLETED', 'REFUSED'],
  decisions: ['DONE', 'CANCELLED', 'CARRIED', 'REJECTED'],
  auditAction: 'VOICE_SHIFT_TASK_DECIDED',
};

export const RESOURCES = [
  'organizations', 'profiles', 'residents', 'resident_relative_links',
  'consent_ledger', 'daily_logs', 'daily_reports', 'daily_agenda',
  'voice_draft_notes', 'family_messages', 'invitations',
  'external_wearable_links', 'wellness_daily', 'audit_logs', 'security_access_logs',
  'rooms', 'beds', 'bed_assignments',
  'resident_events', 'resident_packages',
  'shift_definitions', 'shift_roster', 'shift_tasks', 'shift_plan_approvals', 'shift_handover_versions',
  'voice_devices', 'voice_device_assignments', 'voice_captures', 'voice_segments', 'voice_assignment_queue', 'voice_retention_settings',
  'voice_device_presence', 'device_alert_recipients', 'device_alert_settings', 'device_firmware_releases',
  'organization_feature_flags',
  'voice_sanitized_events', 'organization_report_configs', 'operational_reports',
  'voice_segment_proposals', 'family_voice_report_provenance', 'operational_report_jobs', 'voice_storage_deletions',
  'voice_app_report_jobs', SHIFT_TASK_VOICE.resource,
  'operational_task_groups', 'operational_task_group_members', 'operational_report_action_proposals', 'operational_group_tasks',
  'platform_ai_config',
];

/**
 * Macierz uprawnień. `:own` = wyłącznie rekordy powiązane z zalogowanym
 * użytkownikiem przez aktywne resident_relative_links albo organization_id.
 * Puste [] oznacza, że NIKT nie ma tej możliwości przez aplikację.
 */
export const MATRIX = [
  { resource: 'organizations',           read: ['super_admin', 'org_admin:own'],            create: ['super_admin'],  update: ['super_admin'],            delete: [] },
  { resource: 'profiles',                read: ['super_admin', 'org_admin:own'],            create: ['org_admin'],    update: ['org_admin'],              delete: [] },
  // SC-FAM-08 (FAM-RESIDENT-DATA-MINIMIZATION): bliscy bez odczytu tabeli — dane podopiecznego tylko przez RPC get_family_resident_overview
  { resource: 'residents',               read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin'],              delete: [] },
  { resource: 'resident_relative_links', read: ['org_admin:own', 'legal_guardian:own'],     create: ['org_admin'],    update: ['org_admin'],              delete: [] },
  { resource: 'consent_ledger',          read: ['org_admin:own', 'legal_guardian:own'],     create: ['org_admin'],    update: [],                         delete: [] },
  { resource: 'daily_logs',              read: ['nurse:own', 'org_admin:own'],              create: ['nurse'],        update: ['nurse:own'],              delete: [] },
  { resource: 'daily_reports',           read: ['nurse:own', 'org_admin:own', 'legal_guardian:own', 'family:own'], create: ['nurse'], update: ['nurse:own', 'org_admin:own'], delete: [] },
  { resource: 'daily_agenda',            read: ['nurse:own', 'org_admin:own', 'legal_guardian:own', 'family:own'], create: ['nurse'], update: ['nurse:own'], delete: ['org_admin:own'] },
  { resource: 'voice_draft_notes',       read: ['nurse:own'],                               create: ['nurse'],        update: [],                         delete: ['nurse:own'] },
  { resource: 'family_messages',         read: ['org_admin:own', 'legal_guardian:own', 'family:own'], create: ['org_admin:own', 'legal_guardian:own', 'family:own'], update: [], delete: [] },
  { resource: 'invitations',             read: ['org_admin:own'],                           create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'external_wearable_links', read: ['org_admin:own'],                           create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'wellness_daily',          read: ['org_admin:own', 'nurse:own', 'legal_guardian:own', 'family:own'], create: [], update: [], delete: [] },
  { resource: 'audit_logs',              read: ['super_admin', 'org_admin:own'],            create: ['org_admin'],    update: [],                         delete: [] },
  { resource: 'security_access_logs',    read: ['super_admin'],                             create: [],               update: [],                         delete: [] },

  // Rejestr pokoi (ADR-012). Bliscy nie mają dostępu — numer łóżka to
  // informacja logistyczna placówki, nie coś, co udostępniamy na zewnątrz
  // bez wyraźnej potrzeby. Personel czyta, żeby wiedzieć gdzie iść; edytuje
  // wyłącznie administrator.
  { resource: 'rooms',                   read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'beds',                    read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'bed_assignments',         read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },

  // Zdarzenia pobytu (wypis, zgon, zakończenie umowy, operacyjne zgłoszenie zgonu).
  // Odczyt wyłącznie kierownik placówki (SC-ADM-20). Rejestracja zgłoszenia zgonu także przez nurse (decyzja Michała 2026-11-02).
  { resource: 'resident_events',         read: ['org_admin:own'],                           create: ['org_admin', 'nurse'], update: [],                   delete: [] },
  { resource: 'resident_packages',       read: ['org_admin:own'],                           create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },

  // Zmiany, grafik i zadania zmiany (SC-NUR-12, SC-NUR-13, SC-NUR-15; ADR-021, decyzje Michała z 2026-10-30).
  // Wyłącznie personel — bliscy nie mają do tych zasobów żadnego dostępu (osobne od daily_agenda, która jest współdzielona z rodziną).
  // `nurse:shift_lead` = personel opiekuńczy wyznaczony w grafiku jako kierownik TEJ zmiany (patrz SHIFT_LEAD_SCOPE).
  // Zadania nigdy nie są usuwane: niepotrzebne zadanie się anuluje z powodem (SHIFT_TASK_POLICY.cancelRequiresReason).
  { resource: 'shift_definitions',       read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'shift_roster',            read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: ['org_admin:own'] },
  { resource: 'shift_tasks',             read: ['org_admin:own', 'nurse:own'],              create: ['org_admin:own', 'nurse:own'], update: ['org_admin:own', 'nurse:shift_lead'], delete: [] },
  // Odczyt zadań i akceptacji przez personel wymaga wpisu w grafiku dla klucza danej zmiany.
  { resource: 'shift_plan_approvals',    read: ['org_admin:own', 'nurse:own'],              create: ['org_admin:own', 'nurse:shift_lead'], update: [], delete: [] },
  { resource: 'shift_handover_versions', read: ['org_admin:own', 'nurse:shift_lead'],       create: ['org_admin:own', 'nurse:shift_lead'], update: [], delete: [] },

  // Kanał urządzeń Zero-UI (ADR-022, SC-ADM-26, SC-NUR-18). Bliscy bez dostępu. Nic nie jest usuwane:
  // urządzenie unieważnia się przez revoked_at, wpis wydania zamyka przez ended_at (ewidencja sprzętu,
  // nie autorstwo — od 2026-11-19 autora ustala przedstawienie w sesji).
  // Kolejka „Do przypisania” to jedyne miejsce, w którym kierownicy czytają cudze nagranie, i tylko do czasu decyzji.
  // voice_draft_notes zostaje prywatne dla autora (decyzja Michała z 2026-11-17).
  { resource: 'voice_devices',           read: ['org_admin:own', 'nurse:own'],              create: ['org_admin'],    update: ['org_admin:own'],          delete: [] },
  { resource: 'voice_device_assignments', read: ['org_admin:own', 'nurse:own'],             create: ['org_admin:own', 'nurse:shift_lead'], update: ['org_admin:own', 'nurse:shift_lead'], delete: [] },
  // B1 (#355, SC-ADM-27): obecność w stacji, alert SMS i wydania firmware'u. Bliscy i nurse nie widzą numerów,
  // wydań ani obecności urządzeń (alert nie wskazuje osób, ALERT-11). Obecność zapisuje tylko trasa urządzenia (service_role).
  // Numer odbiorcy usuwa Kierownik placówki od razu na prośbę pracownika; wydanie firmware'u się wstrzymuje, nie usuwa.
  { resource: 'voice_device_presence',    read: ['org_admin:own'], create: [],                update: [],                delete: [] },
  { resource: 'device_alert_recipients',  read: ['org_admin:own'], create: ['org_admin:own'], update: ['org_admin:own'], delete: ['org_admin:own'] },
  { resource: 'device_alert_settings',    read: ['org_admin:own'], create: ['org_admin:own'], update: ['org_admin:own'], delete: [] },
  { resource: 'device_firmware_releases', read: ['super_admin'],   create: ['super_admin'],   update: ['super_admin'],   delete: [] },
  // Surowy materiał jest dostępny przez niezależne, kontrolowane ścieżki autora i kierownika.
  { resource: 'voice_captures',          read: [], create: [], update: [], delete: [] },
  { resource: 'voice_segments',          read: [], create: [], update: [], delete: [] },
  { resource: 'voice_assignment_queue',  read: ['org_admin:own', 'nurse:shift_lead'],       create: [],               update: ['org_admin:own', 'nurse:shift_lead'], delete: [] },
  // Retencja nagrań placówki (SC-NUR-02/AC4, VOICE_RETENTION.setBy). Osobny zasób, bo kierownik placówki nie edytuje organizations.
  { resource: 'voice_retention_settings', read: ['org_admin:own', 'super_admin'],           create: ['org_admin:own', 'super_admin'], update: ['org_admin:own', 'super_admin'], delete: [] },
  // Wielomodułowość platformy (SC-SUP-06, SUP-FEATURE-FLAGS): odizolowane od organizations.settings, zapis wyłącznie super_admin.
  { resource: 'organization_feature_flags', read: ['super_admin', 'org_admin:own', 'nurse:own', 'legal_guardian:own', 'family:own'], create: ['super_admin'], update: ['super_admin'], delete: ['super_admin'] },
  // Silnik raportów operacyjnych i zredagowanych zdarzeń głosowych (VOICE-DOCK-REPORTS, ADR-023).
  // Bliscy bez dostępu (0 wierszy). super_admin zarządza kategoriami per placówka, ale nie czyta treści opieki.
  { resource: 'voice_sanitized_events',      read: ['org_admin:own', 'nurse:own'],              create: [], update: [],                                 delete: [] },
  { resource: 'organization_report_configs', read: ['super_admin', 'org_admin:own', 'nurse:own'], create: ['super_admin'],              update: ['super_admin', 'org_admin:own'],   delete: [] },
  { resource: 'operational_reports',         read: ['org_admin:own', 'nurse:own'],              create: [], update: ['org_admin:own', 'nurse:own'],     delete: [] },
  // Personel czyta fakty własnego autorstwa, kierownik placówki fakty w ustalonym zakresie placówki.
  // Decyzja o faktach jest wykonywana tylko przez audytowany RPC; powiązania raportu zostają po stronie potoku.
  { resource: 'voice_segment_proposals',       read: ['org_admin:own', 'nurse:own'], create: [], update: ['org_admin:own', 'nurse:own'], delete: [] },
  { resource: 'family_voice_report_provenance', read: [], create: [], update: [], delete: [] },
  { resource: 'operational_report_jobs',        read: [], create: [], update: [], delete: [] },
  { resource: 'voice_storage_deletions',        read: [], create: [], update: [], delete: [] },
  { resource: 'voice_app_report_jobs',         read: [], create: [], update: [], delete: [] },
  { resource: SHIFT_TASK_VOICE.resource, read: ['org_admin:own', 'nurse:shift_lead'], create: [], update: ['org_admin:own', 'nurse:shift_lead'], delete: [] },
  // Globalna konfiguracja dostawców AI i auto-fallbacku (SC-SUP-07, SUP-GLOBAL-AI-CONFIG):
  // odczyt w panelu wyłącznie super_admin (w potoku przez service_role); zapis wyłącznie przez atomowe RPC set_platform_ai_config (RPC_ONLY).
  { resource: 'platform_ai_config',      read: ['super_admin'], create: [], update: [], delete: [] },
  // Grupy zadaniowe i zadania z raportów operacyjnych (SC-ADM-28, OPERATIONAL-REPORT-TASK-GROUPS):
  { resource: 'operational_task_groups',             read: ['org_admin:own', 'nurse:own'], create: ['org_admin'], update: ['org_admin:own'], delete: [] },
  { resource: 'operational_task_group_members',      read: ['org_admin:own', 'nurse:own'], create: ['org_admin'], update: [], delete: ['org_admin:own'] },
  { resource: 'operational_report_action_proposals', read: ['org_admin:own', 'nurse:own'], create: [], update: ['org_admin:own'], delete: [] },
  { resource: 'operational_group_tasks',             read: ['org_admin:own', 'nurse:own'], create: ['org_admin'], update: ['org_admin:own', 'nurse:own'], delete: [] },
];

/**
 * Zakres „kierownik zmiany” (wariant B, decyzja Michała 2026-10-30): rola personelu opiekuńczego z dodatkowymi
 * uprawnieniami wyłącznie na zmianie, na której grafik wskazuje ją jako kierownika. Poza tą zmianą działa jak zwykły
 * personel. Zakres dotyczy wyłącznie zasobów z kluczem zmiany. Odczyt jest ograniczony do readResources.
 */
export const SHIFT_LEAD_SCOPE = {
  qualifier: 'shift_lead',
  role: 'nurse',
  resources: ['shift_tasks', 'shift_plan_approvals', 'shift_handover_versions', 'voice_device_assignments', 'voice_assignment_queue', SHIFT_TASK_VOICE.resource],
  capabilities: ['create', 'update'],
  // Kolejka przypisania (ADR-022) i zredagowany dowód przy zadaniu właściwej zmiany.
  readResources: ['voice_assignment_queue', SHIFT_TASK_VOICE.resource, 'shift_handover_versions'],
  derivedFrom: { resource: 'shift_roster', field: 'is_shift_lead' },
  leadsPerShift: 1,
  identity: 'auth.uid() z sesji i organizacja z app_metadata — nigdy z parametrów żądania',
};

/**
 * Wymogi audytowe. audit_logs jest append-only — RLS odrzuca UPDATE i DELETE
 * dla wszystkich ról łącznie z super_admin.
 */
export const AUDIT_REQUIREMENTS = {
  appendOnly: true,
  mustLog: ['delete', 'anonymize', 'consent_grant', 'consent_revoke', 'role_change', 'impersonation', 'report_publish', 'access_revoke', 'PLATFORM_AI_CONFIG_UPDATED'],
  legalBases: ['RODO_ERASURE_REQUEST', 'CONSENT_WITHDRAWN', 'OPERATIONAL_ERROR', 'RETENTION_POLICY', 'COURT_ORDER', 'OTHER'],
  requiresJustification: true,
  retentionDays: 1825,
  status: 'STABLE',
};

/**
 * Okres retencji dostępu dla bliskich (w dniach) po zgonie lub wypisie podopiecznego (SC-FAM-07).
 * Przez ten czas bliscy zachowują wyciszony dostęp do historii raportów i mogą pobrać archiwum.
 * Po upływie tego terminu dostęp zostaje wygaszony.
 */
export const OFFBOARDING_RETENTION_DAYS = 30;

/** Polityki usuwania. Archiwizacja miękka nie kasuje śladu audytowego (SC-ADM-05). */
export const DELETE_POLICIES = [
  {
    entity: 'residents',
    strategy: 'SOFT_ARCHIVE_THEN_RETENTION',
    rationale: 'archived_at odcina rodzinę natychmiast; twardy DELETE dopiero po retencji albo na żądanie z art. 17.',
    familyOffboardingRetentionDays: OFFBOARDING_RETENTION_DAYS,
    cascades: ['daily_logs', 'daily_reports', 'voice_draft_notes', 'voice_assignment_queue', 'voice_sanitized_events', 'wellness_daily'],
  },
  { entity: 'resident_relative_links', strategy: 'REVOKE_NOT_DELETE', rationale: 'Cofnięcie dostępu musi zostawić ślad kto i kiedy — usunięcie wiersza kasuje dowód.', cascades: [] },
];
