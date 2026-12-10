/**
 * voice.contract.mjs — potok notatek głosowych.
 *
 * ŹRÓDŁO PRAWDY dla asystenta głosowego i generowania raportu dla bliskich.
 *
 * Dwa rozstrzygnięcia, które kształtują cały potok:
 *
 * ADR-006 (zero-guessing): model nigdy nie ustala tożsamości pensjonariusza
 * z nagrania. Frontend wysyła twardy UUID, transkrypt idzie do LLM anonimowy,
 * a złączenie następuje w pamięci funkcji brzegowej przed zapisem.
 *
 * ADR-007 (separacja przed LLM): dane medyczne są usuwane z transkryptu ZANIM
 * trafi do modelu, nie po. Model generujący raport dla rodziny nigdy nie widzi
 * nazwy leku. To zaostrzenie wobec pierwotnych user stories, które mówiły tylko,
 * że lek „ląduje w brudnopisie".
 *
 * ADR-022 (kanał urządzeń, 2026-11-17): nagranie z urządzenia (ekran tylko ze stanem) przychodzi
 * bez resident_id. Tożsamość nadal nie pochodzi z modelu: serwer podsuwa kandydatów
 * z rejestru placówki, człowiek potwierdza na etapie ASSIGN, a bez potwierdzenia
 * nagranie nie przechodzi do CLASSIFY.
 */

/** Trzy strumienie, na jakie rozdziela się transkrypt. Kolejność ma znaczenie. */
export const TRANSCRIPT_STREAMS = [
  {
    id: 'MEDICAL',
    order: 1,
    destination: 'daily_logs.raw_data',
    reachesLLM: false,
    audience: ['nurse', 'org_admin'],
    desc: 'Leki, diagnozy, wyniki badań, parametry życiowe zestawiane w celu oceny kondycji.',
    rule: 'Usuwane z transkryptu PRZED wysłaniem do LLM. Zapisywane wyłącznie w brudnopisie personelu.',
  },
  {
    id: 'DISCOMFORT',
    order: 2,
    destination: 'daily_logs.raw_data + daily_reports.draft',
    reachesLLM: true,
    audience: ['nurse', 'org_admin'],
    desc: 'Zdarzenia naruszające godność: wymioty, biegunka, nietrzymanie.',
    rule: 'Oryginał zostaje w brudnopisie. Do raportu trafia wyłącznie ogólny opis dyskomfortu.',
  },
  {
    id: 'BEHAVIORAL',
    order: 3,
    destination: 'daily_reports.draft',
    reachesLLM: true,
    audience: ['nurse', 'org_admin', 'legal_guardian', 'family'],
    desc: 'Zachowanie, nastrój, apetyt, udział w zajęciach.',
    rule: 'Podstawa raportu dla bliskich.',
  },
];

/**
 * Kategorie danych medycznych wg definicji z art. 4 pkt 15 i art. 9 RODO (ADR-007).
 * Wykrycie którejkolwiek kieruje fragment do strumienia MEDICAL.
 */
export const MEDICAL_CATEGORIES = [
  { id: 'medication',      desc: 'Nazwy leków, dawki, pory podania, plany terapeutyczne.' },
  { id: 'diagnosis',       desc: 'Rozpoznania, historie chorób, jednostki chorobowe.' },
  { id: 'test_result',     desc: 'Wyniki badań laboratoryjnych i obrazowych.' },
  { id: 'vital_sign',      desc: 'Ciśnienie, poziom cukru, EKG, saturacja — parametry oceniające kondycję organizmu.' },
  { id: 'clinical_advice', desc: 'Zalecenia lekarskie, zmiany terapii.' },
];

/** Etapy potoku. Każdy ma jawne wejście i wyjście — brak etapu „AI decyduje". */
export const PIPELINE_STAGES = [
  { id: 'CAPTURE',   actor: 'nurse',        input: 'audio oraz resident_id (UUID) wyłącznie w trybie o podopiecznym', output: 'nagranie źródłowe', desc: 'Tryb APP zachowuje podopiecznego wybranego przed nagraniem. APP_GENERAL i DEVICE przyjmują nagranie głosowe do przypisania fragmentów.' },
  { id: 'TRANSCRIBE', actor: 'system',      input: 'audio',                      output: 'transkrypt tekstowy', desc: 'Transkrypcja bez kontekstu tożsamości.' },
  { id: 'ASSIGN',    actor: 'nurse', automaticActor: 'system', input: 'fragment transkryptu + rejestr tej placówki', output: 'zakres fragmentu i źródło przypisania albo kolejka wyjątków', desc: 'Serwer przypisuje jedno spójne dopasowanie na potrzeby szkicu. Personel rozstrzyga wyjątki. Fragment o nieustalonym zakresie czeka przed CLASSIFY.' },
  { id: 'CLASSIFY',  actor: 'system',       input: 'transkrypt',                 output: 'trzy strumienie',   desc: 'Rozdział na MEDICAL / DISCOMFORT / BEHAVIORAL przed wejściem do LLM.' },
  { id: 'REDACT',    actor: 'system',       input: 'strumień MEDICAL',           output: 'transkrypt bez danych medycznych', desc: 'Usunięcie fragmentów medycznych. Nieodwracalne dla ścieżki LLM.' },
  { id: 'GENERATE',  actor: 'llm',          input: 'transkrypt zredagowany, anonimowy', output: 'draft raportu', desc: 'Model nie zna tożsamości i nie widzi danych medycznych.' },
  { id: 'REJOIN',    actor: 'edge_function', input: 'draft + resident_id',       output: 'daily_reports (draft)', desc: 'Złączenie z tożsamością w pamięci, przed zapisem.' },
  { id: 'APPROVE',   actor: 'nurse',        input: 'draft',                      output: 'daily_reports (published)', desc: 'Publikacja wymaga człowieka. Dopiero wtedy RLS odsłania raport bliskim.' },
];

/**
 * Źródła nagrań (ADR-022). `residentId` mówi, kiedy znany jest podopieczny:
 * AT_CAPTURE — UUID wybranego podopiecznego w żądaniu z aplikacji.
 * AT_ASSIGN — bez wybranego podopiecznego, zakres ustala serwer albo kierownik na etapie ASSIGN.
 * Model raportowy otrzymuje anonimową treść.
 */
export const CAPTURE_SOURCES = [
  { id: 'APP',    residentId: 'AT_CAPTURE', author: 'Sesja zalogowanego użytkownika', desc: 'Aplikacja: podopieczny wybrany przed nagraniem (SC-NUR-02).' },
  { id: 'APP_GENERAL', residentId: 'AT_ASSIGN', author: 'Sesja zalogowanego użytkownika', desc: 'Aplikacja: nagranie ogólne bez wstępnego zakresu (SC-NUR-19).' },
  { id: 'DEVICE', residentId: 'AT_ASSIGN',  author: 'Deklaracja z przedstawienia na początku sesji urządzenia (DEVICE_INGEST_PROTOCOL.authorship)', desc: 'Urządzenie z ekranem tylko ze stanem, bez treści nagrań i nazwisk, M5Stack StickS3 (SC-NUR-17).' },
];

/**
 * Przypisanie zakresu i autora fragmentu nagrania (SC-NUR-18).
 * Kolejka jest osobnym zasobem: kierownik zmiany i kierownik placówki czytają wyłącznie
 * pozycje czekające na decyzję, a voice_draft_notes zostaje prywatne dla autora
 * (decyzja Michała z 2026-11-17).
 */
export const RESIDENT_ASSIGNMENT = {
  appliesTo: ['APP', 'APP_GENERAL', 'DEVICE'],
  selectedResidentReview: {
    source: 'APP',
    outcomes: ['RESIDENT', 'UNASSIGNABLE'],
    rule: 'Spójny fragment pozostaje przy podopiecznym wybranym w aplikacji. Sprzeczne lub niejednoznaczne wskazanie czeka na decyzję przed klasyfikacją. Rozstrzygnięcie zachowuje wybranego podopiecznego i autora sesji albo wyłącza fragment z przetwarzania.',
  },
  captureResource: 'voice_captures',
  segmentResource: 'voice_segments',
  queueResource: 'voice_assignment_queue',
  suggestedBy: 'server',
  llmIdentifies: false,
  matchOn: ['nazwisko podopiecznego', 'numer pokoju (rooms.number)', 'etykieta łóżka (beds.label)'],
  matchScope: 'Wyłącznie rejestr placówki z uwierzytelnionej sesji lub zweryfikowanego źródła nagrania.',
  autoAssign: {
    actor: 'system',
    condition: 'SINGLE_CONSISTENT_REGISTRY_MATCH',
    output: 'DRAFT_ONLY',
  },
  facilityScope: 'Wyłącznie jawna sprawa placówki. Brak podopiecznego pozostaje nieustalonym zakresem.',
  reviewReasons: ['NO_MATCH', 'MULTIPLE_MATCHES', 'CONFLICTING_EVIDENCE', 'MIXED_SEGMENT', 'NO_AUTHOR', 'TIME_UNCERTAIN'],
  authorAttribution: ['AUTHENTICATED_SESSION', 'DECLARED_SESSION', 'MANUAL_SEGMENT_CORRECTION', 'UNKNOWN'],
  confirmedBy: ['nurse:shift_lead', 'org_admin:own'],
  outcomes: ['RESIDENT', 'FACILITY', 'UNASSIGNABLE'],
  onUnconfirmed: 'HOLD_BEFORE_CLASSIFY',
  onUnassignable: 'Fragment pozostaje w chronionym źródle do upływu VOICE_RETENTION i jest wyłączony z raportów oraz zadań.',
  afterDecision: 'Pozycja znika z kolejki po rozstrzygnięciu wszystkich wyjątków, zamknięciu jako nie do przypisania lub zapisie podziału.',
  sourceReview: {
    requiredAal: 'aal2',
    facilityRole: 'org_admin',
    shiftLeadRole: 'nurse',
    timeModes: ['SHIFT_ONLY', 'VERIFIED_START'],
    bases: ['ROSTER_VERIFIED', 'SOURCE_VERIFIED', 'STAFF_CONFIRMED'],
    sourceReasons: ['TIME_UNCERTAIN', 'MIXED_SEGMENT'],
    auditActions: ['VOICE_SEGMENT_TIME_CORRECTED', 'VOICE_SEGMENT_SPLIT'],
    childStates: ['WAITING', 'PROCESSING', 'READY', 'UNAVAILABLE'],
    splitParentStatus: 'SPLIT',
    splitMaxParts: 12,
    maxAudioBytes: 25 * 1024 * 1024,
    queuePageSize: 50,
    timeReference: 'SHIFT_POLICY.timezone',
  },
  oneRecordingOneResident: false,
  oneSegmentOneResident: true,
  audit: 'audit_logs: identyfikator fragmentu, metoda i czas przypisania, identyfikatory poprzedniego i nowego przypisania oraz osoba przy korekcie ręcznej.',
  status: 'STABLE',
};

/**
 * Retencja surowych nagrań (SC-NUR-02/AC3 i AC4, decyzja Michała z 2026-11-17).
 * ttlDays to wartość domyślna. Placówka może ją zmienić w zakresie minDays–maxDays.
 * Po terminie znika plik i wiersz nagrania; zatwierdzone raporty i fakty w daily_logs zostają.
 */
export const VOICE_RETENTION = {
  table: 'voice_draft_notes',
  storageBucket: 'voice-recordings',
  ttlDays: 30,
  minDays: 7,
  maxDays: 90,
  scope: 'organization',
  settingsResource: 'voice_retention_settings',
  setBy: ['org_admin:own', 'super_admin'],
  deletes: ['plik nagrania i transkrypty w voice-recordings', 'wiersz voice_draft_notes',
    'voice_captures i jego voice_segments', 'pozycje voice_assignment_queue tego nagrania'],
  keeps: ['daily_reports', 'daily_logs', 'voice_sanitized_events', 'operational_reports'],
  auditChange: true,
  enforcedBy: 'cron bazodanowy',
  status: 'STABLE',
};

/**
 * Bramka mowy po etapie TRANSCRIBE (VOICE-STT-NO-FABRICATION, SC-NUR-02/AC5, #413, decyzja Michała z 2026-12-04).
 * Whisper na ciszy i niezrozumiałym dźwięku zwraca frazy z danych uczących („Dziękuję.”,
 * „Dzięki za oglądanie!”). W notatce personelu byłby to sfabrykowany fakt, więc brak mowy
 * jest jawnym stanem NO_SPEECH, a nie tekstem. Pomiar na 44 nagraniach StickS3: segmenty
 * z mową miały no_speech_prob 0,01–0,09, wymyślone 0,60–0,75; jeden przypadek (0,30)
 * łapie dopiero lista fraz — dlatego dwa filtry naraz.
 * Fraza porównywana jest z całym transkryptem po normalizacji (małe litery, bez interpunkcji
 * i nadmiarowych spacji): pojedyncze „dziękuję” w środku notatki zostaje.
 */
export const STT_SPEECH_GATE = {
  stage: 'TRANSCRIBE',
  providers: ['GROQ', 'PRIVATE_EOG_VPS'],
  request: { responseFormat: 'verbose_json', temperature: 0 },
  noSpeechProbMax: 0.5,
  // Sam filtr fraz przepuści każdą wymyśloną frazę spoza listy (review #428): tylko dane syntetyczne.
  missingNoSpeechProb: { mode: 'PHRASE_FILTER_ONLY', allowedData: 'SYNTHETIC_ONLY' },
  // Dostawca bez no_speech_prob dostaje prawdziwe nagrania dopiero po spełnieniu obu warunków.
  realDataAcceptance: {
    noSpeechSignal: ['no_speech_prob w każdym segmencie', 'udokumentowany VAD (np. faster-whisper vad_filter) przed modelem'],
    trial: ['cisza', 'cicha mowa z odległości noszenia na piersi'],
    pendingFor: ['PRIVATE_EOG_VPS'],
  },
  phraseMatch: 'WHOLE_TRANSCRIPT_NORMALIZED',
  hallucinationPhrases: [
    'dziękuję',
    'dziękuję bardzo',
    'dzięki',
    'dzięki za oglądanie',
    'dziękuję za oglądanie',
    'dziękuję za uwagę',
    'napisy stworzone przez społeczność amara.org',
    'zapraszam do subskrypcji',
  ],
  noSpeechState: 'NO_SPEECH',
  logCode: 'VOICE_STT_NO_SPEECH',
  status: 'PROPOSED',
};

/** Metadane pochodzenia treści AI, wymagane do audytu (SC-NUR-03/AC1). */
export const AI_PROVENANCE_FIELDS = ['ai_model', 'ai_prompt_version', 'ai_generated_at', 'approved_by', 'approved_at'];

/** Kategorie zgłoszeń błędu AI (SC-COMP-01/AC2). */
export const AI_FEEDBACK_CATEGORIES = ['medical_error', 'hallucination', 'privacy_violation', 'tone_violation', 'mdr_violation'];

/** Aktualna wersja promptów potoku głosu zgodna z MDR i EU DPA (Etap 6D). */
export const PROMPT_VERSION = 'v2.1.0-mdr-eu-dpa';

/**
 * Konfigurowalny silnik kategorii raportów operacyjnych per placówka (VOICE-DOCK-REPORTS, ADR-023).
 * Działa w ramach modułu module_voice_and_reports obok raportu dobowego daily_reports.
 */
export const OPERATIONAL_REPORT_ENGINE = {
  moduleKey: 'module_voice_and_reports',
  delegationFlagKey: 'allow_org_admin_report_config',
  sanitizedEventResource: 'voice_sanitized_events',
  proposalsResource: 'voice_segment_proposals',
  configResource: 'organization_report_configs',
  reportResource: 'operational_reports',
  captureScopes: {
    APP: ['resident'],
    APP_GENERAL: ['resident', 'facility'],
    DEVICE: ['resident', 'facility'],
  },
  defaultCategories: [
    {
      code: 'audit_operational',
      label: 'Raport audytowy',
      defaultSchedule: 'daily',
      defaultSections: ['summary', 'events', 'action_items'],
      defaultRecipientRoles: ['org_admin'],
      requiresApproval: true,
      defaultRetentionDays: 365,
    },
    {
      code: 'technical_maintenance',
      label: 'Raport dla działu technicznego',
      defaultSchedule: 'daily',
      defaultSections: ['summary', 'events', 'locations', 'action_items'],
      defaultRecipientRoles: ['org_admin', 'nurse'],
      requiresApproval: true,
      defaultRetentionDays: 365,
    },
    {
      code: 'catering_kitchen',
      label: 'Raport o kuchni i cateringu',
      defaultSchedule: 'daily',
      defaultSections: ['summary', 'events', 'action_items'],
      defaultRecipientRoles: ['org_admin', 'nurse'],
      requiresApproval: true,
      defaultRetentionDays: 365,
    },
  ],
  reportRetention: {
    defaultDays: 365,
    minDays: 30,
    maxDays: 1825,
    scope: 'organization_category',
    configuredBy: ['super_admin', 'org_admin:own'],
    enforcedBy: 'cleanup_expired_operational_reports',
  },
  onResidentErasure: 'REVERT_TO_DRAFT_OR_NO_DATA',
  allowedSchedules: ['manual', 'per_shift', 'daily', 'weekly'],
  allowedSections: ['summary', 'events', 'locations', 'action_items', 'source_quotes'],
  allowedRecipientRoles: ['org_admin', 'nurse'],
  forbiddenRecipientRoles: ['family', 'legal_guardian'],
  categoryCreatedBy: ['super_admin'],
  categoryConfiguredBy: ['super_admin', 'org_admin:own'],
  sanitizedEventCreatedBy: 'service_role_pipeline',
  reportGeneratedBy: 'service_role_pipeline',
  reportApprovedBy: ['org_admin:own', 'nurse:own'],
  writePathPolicy: 'RPC_ONLY',
  blockImpersonation: true,
  superAdminReadsReportContent: false,
  medicalStreamExcluded: true,
  excludeOperationalFactsFromFamilyReport: true,
  noFabricationOnEmpty: true,
  maskBeforeLlm: ['pesel', 'phone', 'email', 'resident_name', 'room_number', 'bed_label'],
  draftRetentionLinkPolicy: 'SET_NULL_ON_DRAFT_EXPIRY',
  deleteStrategy: 'ARCHIVE_NOT_DELETE',
  auditActions: {
    categoryUpsert: 'ORG_REPORT_CATEGORY_UPSERTED',
    configUpdate: 'ORG_REPORT_CONFIG_UPDATED',
    reportGenerate: 'OPERATIONAL_REPORT_GENERATED',
    reportApprove: 'OPERATIONAL_REPORT_APPROVED',
  },
  status: 'STABLE',
};

/**
 * Grupy zadaniowe i obieg zadań z działań raportów operacyjnych (SC-ADM-28, OPERATIONAL-REPORT-TASK-GROUPS).
 */
export const OPERATIONAL_REPORT_TASK_GROUPS = {
  moduleKey: 'module_voice_and_reports',
  groupResource: 'operational_task_groups',
  memberResource: 'operational_task_group_members',
  proposalResource: 'operational_report_action_proposals',
  taskResource: 'operational_group_tasks',
  adminGroupsRoute: '/admin/groups',
  staffQueueRoute: '/staff/group-tasks',
  proposalStatuses: ['PENDING', 'CREATED', 'REJECTED'],
  taskStatuses: ['OPEN', 'IN_PROGRESS', 'DONE'],
  maxActionTextLength: 500,
  retentionDays: 365,
  writePathPolicy: 'RPC_ONLY',
  auditActions: {
    groupUpserted: 'OPERATIONAL_TASK_GROUP_UPSERTED',
    groupArchived: 'OPERATIONAL_TASK_GROUP_ARCHIVED',
    memberAdded: 'OPERATIONAL_TASK_GROUP_MEMBER_ADDED',
    memberRemoved: 'OPERATIONAL_TASK_GROUP_MEMBER_REMOVED',
    proposalsDecided: 'OPERATIONAL_REPORT_PROPOSALS_DECIDED',
    taskClaimed: 'OPERATIONAL_GROUP_TASK_CLAIMED',
    taskCompleted: 'OPERATIONAL_GROUP_TASK_COMPLETED',
  },
};

