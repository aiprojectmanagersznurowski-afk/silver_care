/**
 * integration.contract.mjs — warstwa pośrednia między źródłami zewnętrznymi a rdzeniem.
 *
 * ADR-002: `care_homes` z dokumentu Polar i `organizations` ze schematu
 * produkcyjnego to ten sam byt pod dwiema nazwami. Rdzeń nazywa się
 * `organizations` i `residents`. Identyfikatory zewnętrzne NIE mieszkają na
 * rekordzie rdzenia — żyją w tabelach mapujących.
 *
 * Powód: jeden pensjonariusz może mieć jutro drugie urządzenie innego producenta,
 * a placówka może mieć własny identyfikator w systemie sieci. Gdyby `polar_user_id`
 * siedział na `residents`, każdy nowy dostawca oznaczałby migrację rdzenia.
 */

export const PROVIDERS = [
  { id: 'POLAR', kind: 'WEARABLE', status: 'ACTIVE',  region: 'EU_FINLAND', auth: 'OAUTH2', desc: 'Polar 360 przez AccessLink API. Dostawca referencyjny MVP.' },
  { id: 'GARMIN', kind: 'WEARABLE', status: 'PLANNED', region: 'UNKNOWN',  auth: 'OAUTH2', desc: 'Rozważany wariant zapasowy. Wymaga weryfikacji lokalizacji przetwarzania przed włączeniem.' },
  { id: 'TERRA',  kind: 'AGGREGATOR', status: 'PLANNED', region: 'UNKNOWN', auth: 'API_KEY', desc: 'Agregator wielu producentów. Uniezależnia od jednego dostawcy.' },

  /**
   * GROQ — jedyny zewnętrzny dostawca AI (ADR-009 dla TRANSCRIBE, ADR-024 dla etapów LLM).
   *
   * Udokumentowany wyjątek od reguły „dane nie opuszczają EOG" (INFRA-EU-REGION, R22): Groq
   * przetwarza w USA, bez regionu UE. Transfer na SCC (moduły 2 i 3) z Groq Customer DPA,
   * zawartego przez akceptację Services Agreement na koncie firmowym Silver Care. Globalna
   * zerowa retencja (Global ZDR) włączona w panelu Groq, potwierdzona 2026-12-03 (#365).
   *
   * Od 2026-12-07 Groq obsługuje także etapy modelu językowego: decyzja Michała i Darka,
   * rezygnacja z Mistrala (ADR-024, zastępuje ADR-015). Granica MDR bez zmian: GENERATE
   * dostaje wyłącznie transkrypt po REDACT (ADR-007), a treść MEDICAL trafia do modelu tylko
   * na etapach HANDOVER_STRUCTURE i TASK_PROPOSE, czyli na ścieżce personelu (ADR-021).
   *
   * Dozwolone są wyłącznie modele produkcyjne Groq: DPA nie obejmuje usług Beta ani modeli
   * w wersji preview (Services Agreement §3.6). Modeli „Compound" nie używamy, bo wnoszą
   * dodatkowych podprzetwarzających.
   */
  {
    id: 'GROQ', kind: 'AI', status: 'ACTIVE', region: 'US', auth: 'API_KEY',
    transferMechanism: 'SCC (moduły 2 i 3) z Groq Customer DPA z 15.10.2025, zawartego przez akceptację Services Agreement na koncie firmowym Silver Care.',
    exceptionApprovedBy: 'Michal, 2026-08-27 (TRANSCRIBE, ADR-009); Michal i Darek, 2026-12-03 i 2026-12-07 (etapy LLM, #365, ADR-024)',
    exceptionReason: 'Groq jest jedynym zewnętrznym dostawcą AI po rezygnacji z Mistrala (decyzja Michała i Darka, 2026-12-07). Transkrypcja surowego audio oraz klasyfikacja, raport dla bliskich i przekazanie zmiany idą do jednego dostawcy z jedną umową powierzenia i globalną zerową retencją. Granica MDR pozostaje w potoku: raport dla bliskich powstaje wyłącznie z transkryptu po redakcji danych medycznych.',
    requiresManualZeroRetentionToggle: true,
    zeroRetention: true,
    stages: ['TRANSCRIBE', 'CLASSIFY', 'GENERATE', 'HANDOVER_STRUCTURE', 'TASK_PROPOSE'],
    allowedModels: { TRANSCRIBE: ['whisper-large-v3'], LLM: ['llama-3.3-70b-versatile'] },
    desc: 'GroqCloud (OpenAI-compatible API). Whisper Large v3 (whisper-large-v3, pełny model, nie Turbo — #413) do transkrypcji i model językowy do etapów CLASSIFY, GENERATE, HANDOVER_STRUCTURE i TASK_PROPOSE. Adresy wyłącznie z AI_EGRESS, zmienne wyłącznie z AI_ENV.',
  },
  /**
   * PRIVATE_EOG_VPS — własna infrastruktura AI Silver Care w EOG (SC-SUP-07, SUP-GLOBAL-AI-CONFIG).
   * Serwer VPS na UpCloud (Warszawa, PL) obsługujący prywatne STT (faster-whisper)
   * oraz redakcję PII/medyczną po HTTPS z uwierzytelnieniem Bearer token.
   */
  {
    id: 'PRIVATE_EOG_VPS',
    kind: 'AI_PRIVATE_INFRA',
    status: 'ACTIVE',
    region: 'EU_POLAND',
    auth: 'BEARER_TOKEN',
    stages: ['TRANSCRIBE', 'REDACT'],
    allowedModels: ['faster-whisper'],
    zeroRetention: true,
    desc: 'Własny serwer VPS Silver Care w EOG (UpCloud Warszawa, HTTPS + Bearer token). Obsługuje prywatne STT (/v1/private/stt) oraz redakcję PII/medyczną (/v1/private/redact) bez transferu danych poza EOG.',
  },
  // SMSAPI (B1, #345 F3; region i umowa potwierdzone przez Michała 2026-12-04).
  { id: 'SMSAPI', kind: 'SMS', status: 'ACTIVE', region: 'EU', auth: 'API_KEY',
    desc: 'Bramka SMS (powiadomienia do bliskich F1, alert A6). Treść bez danych osobowych i bez linków w A6. Umowa powierzenia: DPA SMSAPI z 23.07.2025. Wykaz integratorów UKE.' },
];

/** Globalna konfiguracja dostawcy transkrypcji STT i automatycznego fallbacku do Groq (SC-SUP-07, SUP-GLOBAL-AI-CONFIG). */
export const PLATFORM_AI_CONFIG = {
  resource: 'platform_ai_config',
  singletonId: true,
  forbiddenStorage: 'organizations.settings',
  writePathPolicy: 'RPC_ONLY',
  writeRpc: 'set_platform_ai_config',
  managedBy: ['super_admin'],
  blockImpersonation: true,
  neverStoreSecretsInDb: true,
  auditAction: 'PLATFORM_AI_CONFIG_UPDATED',
  sttProviders: ['private_vps', 'groq'],
  sttFallbackProvider: 'groq',
  redactFailClosed: true,
  defaults: {
    sttProvider: 'private_vps',
    autoFallbackEnabled: false,
  },
  status: 'STABLE',
};

/**
 * Dokładna lista endpointów zewnętrznych modeli AI per etap i tryb danych (SEC-AI-LLM-EGRESS, #377).
 *
 * Kod nie ocenia „europejskości" ani zaufania po nazwie hosta: żądanie wychodzi wyłącznie na adres
 * z tej listy (schemat + host + ścieżka), dla etapu i trybu danych, w którym adres jest dozwolony.
 *
 * Tryb danych pochodzi ze zmiennej VOICE_DATA_MODE i musi mieć jedną z wartości `dataModes`.
 * Brak zmiennej albo wartość nieznana = odmowa każdego wywołania zewnętrznego modelu (fail-closed).
 *
 * Od 2026-12-07 jedynym zewnętrznym dostawcą jest Groq (ADR-024). Prywatny VPS w EOG
 * (PRIVATE_EOG_VPS, TRANSCRIBE/REDACT) jest własną infrastrukturą i nie podlega tej liście —
 * jego adres i token kontroluje PLATFORM_AI_CONFIG.
 */
export const AI_EGRESS = {
  dataModeEnv: 'VOICE_DATA_MODE',
  dataModes: ['real', 'synthetic'],
  llmStages: ['CLASSIFY', 'GENERATE', 'HANDOVER_STRUCTURE', 'TASK_PROPOSE'],
  endpoints: [
    {
      id: 'GROQ_CHAT', provider: 'GROQ', region: 'US', url: 'https://api.groq.com/openai/v1/chat/completions',
      stages: ['CLASSIFY', 'GENERATE', 'HANDOVER_STRUCTURE', 'TASK_PROPOSE'], dataModes: ['real', 'synthetic'],
    },
    {
      id: 'GROQ_STT', provider: 'GROQ', region: 'US', url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      stages: ['TRANSCRIBE'], dataModes: ['real', 'synthetic'],
    },
  ],
  // Lokalny mock deweloperski: tylko w trybie synthetic, tylko http(s)://localhost lub 127.0.0.1.
  localMock: { hosts: ['localhost', '127.0.0.1'], dataModes: ['synthetic'] },
  status: 'STABLE',
};

/**
 * Jedyne zmienne środowiskowe konfiguracji AI (SEC-AI-LLM-EGRESS, ADR-024).
 *
 * Kod czyta wyłącznie zmienne z `vars`. Nazwy z `retired` nie mają prawa pojawić się w kodzie
 * aplikacji — pilnuje tego reguła bramki `ai-env-allowlist`. `.env.example` i karta diagnostyki
 * Super Admina biorą nazwy i opisy stąd. `secret: true` = wartości nigdy nie wypisujemy.
 */
export const AI_ENV = {
  vars: [
    { name: 'GROQ_API_KEY', secret: true, required: true, purpose: 'Klucz Groq: transkrypcja i etapy modelu językowego' },
    { name: 'GROQ_LLM_MODEL', secret: false, required: false, purpose: 'Model językowy Groq z PROVIDERS.GROQ.allowedModels.LLM; domyślnie pierwszy z listy' },
    { name: 'VOICE_DATA_MODE', secret: false, required: true, purpose: 'Tryb danych środowiska: real albo synthetic (AI_EGRESS.dataModes)' },
    { name: 'VOICE_PRIVATE_STT_URL', secret: false, required: false, purpose: 'Prywatny endpoint STT na UpCloud (HTTPS); wymagany, gdy transkrypcja idzie przez prywatny VPS' },
    { name: 'VOICE_PRIVATE_REDACT_URL', secret: false, required: true, purpose: 'Prywatny endpoint redakcji tekstu na UpCloud (HTTPS)' },
    { name: 'VOICE_PRIVATE_TOKEN', secret: true, required: true, purpose: 'Token Bearer prywatnego VPS, wspólny dla STT i redakcji' },
  ],
  retired: [
    'EU_LLM_API_KEY', 'MISTRAL_API_KEY', 'EU_LLM_ENDPOINT', 'EU_LLM_MODEL', 'REPORT_LLM_MODEL', 'LLM_API_KEY',
    'ALLOW_DEMO_GROQ_FALLBACK', 'VOICE_REAL_DATA_PILOT', 'VOICE_PRIVATE_STT_TOKEN', 'VOICE_PRIVATE_REDACT_TOKEN',
  ],
  status: 'STABLE',
};

/** Mapowanie pensjonariusza na konto u dostawcy. Jeden rdzeń, wiele powiązań. */
export const WEARABLE_LINK = {
  table: 'external_wearable_links',
  coreKey: 'resident_id',
  externalKeys: ['provider', 'external_user_id', 'external_device_id'],
  uniqueness: 'Jedno AKTYWNE powiązanie na parę (resident_id, provider). Historia zachowana przez unlinked_at.',
  desc: 'Warstwa pośrednia: rdzeń nie wie, że istnieje Polar.',
};

/** Mapowanie placówki na identyfikator w systemie zewnętrznym. */
export const ORG_LINK = {
  table: 'external_org_links',
  coreKey: 'organization_id',
  externalKeys: ['provider', 'external_org_id'],
  uniqueness: 'Jedno aktywne powiązanie na parę (organization_id, provider).',
  desc: 'Obsługuje sieci placówek i systemy źródłowe używające własnego nazewnictwa (np. care_home).',
};

/**
 * Normalizacja: surowe pola dostawcy → kanoniczne pola `wellness_daily`.
 * `familyVisible` odsyła do presentation.contract — tam jest granica MDR (ADR-005).
 */
export const FIELD_MAPPINGS = [
  { canonical: 'steps_total',            provider: 'POLAR', from: 'activity.active_steps',                     kind: 'BEHAVIORAL',   familyVisible: true },
  { canonical: 'active_minutes',         provider: 'POLAR', from: 'activity.duration (ISO 8601 → minuty)',     kind: 'BEHAVIORAL',   familyVisible: true },
  { canonical: 'calories_total',         provider: 'POLAR', from: 'activity.calories',                          kind: 'BEHAVIORAL',   familyVisible: false },
  { canonical: 'sleep_duration_min',     provider: 'POLAR', from: 'sleep.sleep_end_time − sleep_start_time',    kind: 'BEHAVIORAL',   familyVisible: true },
  { canonical: 'sleep_start_time',       provider: 'POLAR', from: 'sleep.sleep_start_time',                     kind: 'BEHAVIORAL',   familyVisible: true },
  { canonical: 'sleep_end_time',         provider: 'POLAR', from: 'sleep.sleep_end_time',                       kind: 'BEHAVIORAL',   familyVisible: true },
  { canonical: 'sleep_score',            provider: 'POLAR', from: 'sleep.sleep_score',                          kind: 'PHYSIOLOGICAL', familyVisible: false },
  { canonical: 'hrv_ms',                 provider: 'POLAR', from: 'nightly_recharge.heart_rate_variability_ms', kind: 'PHYSIOLOGICAL', familyVisible: false },
  { canonical: 'resting_heart_rate_bpm', provider: 'POLAR', from: 'nightly_recharge.heart_rate_bpm',            kind: 'PHYSIOLOGICAL', familyVisible: false },
  { canonical: 'breathing_rate',         provider: 'POLAR', from: 'nightly_recharge.breathing_rate',            kind: 'PHYSIOLOGICAL', familyVisible: false },
];

/** Warunki, bez których ingest nie ma prawa zapisać ani jednego wiersza. */
export const INGEST_PRECONDITIONS = [
  { id: 'active_consent',   desc: 'Aktywna zgoda na cel wellness_data_ingest w consent_ledger.', onFail: 'REJECT_AND_LOG' },
  { id: 'resident_active',  desc: 'Pensjonariusz nie jest zarchiwizowany ani usunięty (SC-ADM-05/AC3).', onFail: 'REJECT_AND_LOG' },
  { id: 'link_active',      desc: 'Istnieje aktywne powiązanie w external_wearable_links.', onFail: 'REJECT_AND_LOG' },
  { id: 'idempotency',      desc: 'Ta sama paczka danych nie może utworzyć drugiego wiersza — klucz (resident_id, provider, date, metric).', onFail: 'UPSERT' },
];

/** Próg uznania urządzenia za odłączone (SC-FAM-03/AC3). Opisowy, nie alarmowy. */
export const SYNC_STALENESS = { thresholdHours: 6, message: 'Urządzenie obecnie poza zasięgiem huba', kind: 'INFORMATIONAL', status: 'STABLE' };

/**
 * Uwierzytelnienie urządzenia nagrywającego (ADR-022, SC-ADM-26). Urządzenie to nie użytkownik:
 * token nie daje odczytu żadnych danych, wyłącznie przyjęcie nagrań tego urządzenia, zgłoszenie obecności
 * i pobranie obrazu firmware'u pod podpisany adres z oferty (1.3.0).
 * Firmware: repozytorium silver-care-devices, które przypina device-protocol.json z generated/.
 */
export const DEVICE_AUTH = {
  device: 'M5Stack StickS3 (SKU K150)',
  credential: 'Token per urządzenie, pokazywany jeden raz przy rejestracji',
  header: 'X-Device-Token',
  storedAs: 'token_hash',
  revocation: 'voice_devices.revoked_at — unieważniony token dostaje odmowę, nagrania zostają zaszyfrowane na urządzeniu',
  // Status urządzenia w rejestrze (B1, #355; VOICE-DEVICE-CHECKIN, VOICE-DEVICE-RETURN-ALERT).
  deviceStatuses: [
    { id: 'ACTIVE',  countedInStation: true,  returnAlert: true,  desc: 'Urządzenie w obiegu.' },
    { id: 'RESERVE', countedInStation: false, returnAlert: false, desc: '„W rezerwie”: odłożone na zapas; nie liczone w stacji i bez alertu (ALERT-12).' },
    { id: 'REVOKED', countedInStation: false, returnAlert: false, desc: 'Unieważnione (revoked_at); zgłoszenie takiego urządzenia wyzwala A7.' },
  ],
  grants: ['voice_upload', 'presence_report', 'firmware_download'],
  sessionAccess: false,
  serviceRoleOnDevice: false,
  status: 'STABLE',
};

/**
 * Protokół przyjęcia nagrania z urządzenia (SC-NUR-17, ADR-022 pkt 3).
 * Urządzenie wysyła plik prosto do prywatnego Storage pod podpisany adres.
 * Urządzenie kasuje nagranie wyłącznie po odpowiedzi z deviceMayDelete: true.
 */
export const DEVICE_INGEST_PROTOCOL = {
  version: '1.3.0',
  endpoint: '/api/voice/device',
  runtime: 'Next.js, Vercel fra1',
  storageRegion: 'EU',
  steps: [
    { id: 'INIT',   desc: 'Urządzenie wysyła token i metadane nagrania. Serwer zwraca podpisany adres zapisu w Storage albo DUPLICATE, jeśli nagranie już przyjęto.' },
    { id: 'UPLOAD', desc: 'Urządzenie wysyła plik prosto do Storage pod podpisany adres.' },
    { id: 'COMMIT', desc: 'Serwer ponownie uwierzytelnia urządzenie, sprawdza rozmiar i SHA-256 pliku oraz zapisuje nagranie w voice_captures ze źródłem DEVICE. Potok asynchroniczny transkrybuje i przypisuje fragmenty; wyjątki trafiają do kolejki „Do przypisania”.' },
    // 1.3.0 (B1, #355; CHECKOUT w 1.3.0 — decyzja Michała z 2026-12-04)
    { id: 'CHECKIN',  desc: 'Zgłoszenie obecności w stacji z polami technicznymi. Odpowiedź może zawierać ofertę aktualizacji firmware\'u.' },
    { id: 'CHECKOUT', desc: 'Opcjonalne zgłoszenie wyjęcia ze stacji (najwyżej 5 s próby). Brak odpowiedzi niczego nie blokuje.' },
    { id: 'FIRMWARE', desc: 'Pobranie obrazu pod podpisany adres z oferty; obraz trafia do nieaktywnego slotu OTA.' },
  ],
  // Obecność w stacji (VOICE-DEVICE-CHECKIN): wyłącznie pola techniczne, bez osoby.
  presence: {
    intervalMinutes: 5,      // DEV-NET-05
    inStationMinutes: 15,    // STA-05
    checkoutTimeoutSeconds: 5, // DEV-NET-06
    body: ['battery_pct', 'pending_count', 'firmware_version', 'clock_state', 'update_result'],
    updateResults: ['NONE', 'APPLIED', 'UPDATE_HASH_MISMATCH', 'UPDATE_SIGNATURE_REJECTED', 'UPDATE_INTERRUPTED', 'UPDATE_FAILED', 'UPDATE_ROLLED_BACK'],  // kody z lib/fw_update (silver-care-devices#20)
  },
  // Aktualizacje (VOICE-DEVICE-FIRMWARE-UPDATE): placówka nie wstrzymuje aktualizacji bezpieczeństwa (OTA-09, decyzja Michała z 2026-12-04).
  firmwareUpdate: {
    rings: ['test', 'pilot', 'all'],
    offer: ['version', 'size_bytes', 'sha256', 'url', 'expires_at', 'ring'],
    onlyNewerVersion: true,
    selfTestRollback: true,
    pauseRelease: 'super_admin',
    facilityCanPauseSecurityUpdates: false,
  },
  idempotencyKey: ['device_id', 'client_capture_id'],
  fields: {
    required: ['client_capture_id', 'session_id', 'session_seq', 'recorded_at', 'clock_state', 'age_ms', 'duration_ms', 'sha256', 'size_bytes', 'codec', 'firmware_version'],
    forbidden: ['resident_id', 'resident_name', 'pesel', 'transcript'],
    formats: {
      session_id: 'UUID v4 (string), unikalny dla sesji urządzenia',
      session_seq: 'liczba całkowita >= 1 (integer), numer nagrania w obrębie sesji (1 = przedstawienie)',
      age_ms: 'liczba całkowita >= 0 (integer), czas w milisekundach od nagrania do INIT (0 przy UNKNOWN)',
    },
  },
  codecs: ['IMA_ADPCM_WAV', 'OPUS'],
  // Format żądań (1.1.0, decyzja Michała z 2026-11-17): jeden plik dla makiety, firmware'u i endpointu Next.js.
  // device_id serwer bierze z tokenu w nagłówku DEVICE_AUTH.header — nie jest polem żądania.
  wire: {
    contentType: 'application/json',
    requests: [
      { step: 'INIT',   method: 'POST', path: '/api/voice/device',        body: ['client_capture_id', 'session_id', 'session_seq', 'recorded_at', 'clock_state', 'age_ms', 'duration_ms', 'sha256', 'size_bytes', 'codec', 'firmware_version'], responses: ['UPLOAD_URL', 'DUPLICATE', 'DEVICE_REVOKED', 'FORBIDDEN_FIELD', 'RETRY_LATER'] },
      { step: 'COMMIT', method: 'POST', path: '/api/voice/device/commit', body: ['client_capture_id', 'sha256'], responses: ['ACCEPTED', 'DUPLICATE', 'DEVICE_REVOKED', 'HASH_MISMATCH', 'RETRY_LATER'] },
      { step: 'CHECKIN',  method: 'POST', path: '/api/voice/device/checkin',  body: ['battery_pct', 'pending_count', 'firmware_version', 'clock_state', 'update_result'], responses: ['OK', 'DEVICE_REVOKED', 'FORBIDDEN_FIELD', 'RETRY_LATER'] },
      { step: 'CHECKOUT', method: 'POST', path: '/api/voice/device/checkout', body: ['pending_count'], responses: ['OK', 'DEVICE_REVOKED', 'RETRY_LATER'] },
    ],
    firmware: { method: 'GET', url: 'update.url z odpowiedzi CHECKIN (podpisany adres, ważny do update.expires_at)', contentType: 'application/octet-stream' },
    upload: {
      method: 'PUT',
      url: 'upload_url z odpowiedzi UPLOAD_URL (podpisany adres Storage, ważny do upload_expires_at)',
      contentTypes: { IMA_ADPCM_WAV: 'audio/wav', OPUS: 'audio/ogg' },
      success: 'HTTP 200 z Storage; urządzenie robi wtedy COMMIT',
    },
    responseBody: {
      always: ['code', 'server_time'],
      UPLOAD_URL: ['upload_url', 'upload_expires_at'],
      RETRY_LATER: ['retry_after_s'],
      OK: ['update'],  // update: null albo obiekt z polami firmwareUpdate.offer
    },
  },
  // Zegar (1.2.0, decyzja Michała z 2026-11-19): StickS3 nie ma układu RTC (pomiar devices#4). Czas przetrwa
  // restart, ginie po wyłączeniu. Urządzenie ustawia zegar z server_time każdej odpowiedzi w stacji.
  clock: {
    marker: 'TIME_UNCERTAIN',
    serverTime: 'server_time w każdej odpowiedzi: UTC, ISO 8601 z milisekundami',
    ageMs: 'Czas od nagrania do wysłania INIT według licznika urządzenia, w milisekundach; 0 przy UNKNOWN',
    states: [
      { id: 'SYNCED',   recordedAt: 'recorded_at z urządzenia', desc: 'Zegar był ustawiony z server_time i urządzenie nie straciło od tego czasu zasilania.' },
      { id: 'RELATIVE', recordedAt: 'chwila przyjęcia INIT minus age_ms', desc: 'Zegar nie był ustawiony, ale urządzenie nie straciło zasilania od nagrania, więc licznik jest ciągły.' },
      { id: 'UNKNOWN',  recordedAt: 'recorded_at z urządzenia, niewiarygodny', desc: 'Urządzenie straciło zasilanie między nagraniem a synchronizacją.' },
    ],
    uncertainStates: ['UNKNOWN'],
    when: 'clock_state UNKNOWN albo wyliczony recorded_at w przyszłości względem server_time albo wcześniejszy niż ostatnia synchronizacja zegara urządzenia minus 24 godziny',
    effect: 'Kierownik zmiany przypisuje nagranie do zmiany ręcznie.',
  },
  // Autorstwo (1.2.0, decyzja Michała z 2026-11-19): urządzenia są wspólne. Opiekunka bierze dowolne
  // i przedstawia się w pierwszym nagraniu sesji. Zastępuje stały przydział z 2026-11-17.
  authorship: {
    source: 'SELF_INTRODUCTION',
    rule: 'Przedstawienie w nagraniu z session_seq 1 ustala deklarowanego autora sesji. Ręczna korekta autora fragmentu ma pierwszeństwo przed deklaracją.',
    sessionInactivityTimeoutMinutes: 180,
    sessionStart: [
      'Opróżnienie urządzenia w stacji (wszystkie nagrania potwierdzone ACCEPTED albo DUPLICATE)',
      'Gest „Nowa osoba” na urządzeniu (przytrzymanie bocznego przycisku przez 3 s)',
      'Bezczynność urządzenia powyżej 3 godzin (sessionInactivityTimeoutMinutes) — automatyczne rozpoczęcie nowej sesji i ekran „Przedstaw się”',
    ],
    outOfOrderPolicy: 'RETROACTIVE_ON_SEQ_1',
    outOfOrderRule: 'Jeśli nagrania z session_seq > 1 dotrą przed session_seq 1 (np. po retry nieudanego PUT), pozostają tymczasowo jako NO_AUTHOR, a po dotarciu i transkrypcji session_seq 1 serwer retroaktywnie uzupełnia brakującą deklarację autora z zachowaniem ręcznych korekt.',
    matchedBy: 'server',
    llmIdentifies: false,
    matchOn: ['imię i nazwisko z transkryptu nagrania session_seq 1, porównane z personelem placówki urządzenia'],
    whenUnique: 'Deklarowany autor sesji ustawiany automatycznie, zapis w audit_logs',
    ambiguousResolvedBy: ['nurse:shift_lead', 'org_admin:own'],
    whenMissing: 'NO_AUTHOR — brak przedstawienia, brak dopasowania albo kilka osób; nagranie przyjęte, uprawniony kierownik rozstrzyga autorstwo fragmentów w kolejce',
    deviceRegistry: 'voice_device_assignments to opcjonalna ewidencja wydania sprzętu i nie wyznacza autora',
  },
  responses: [
    { code: 'UPLOAD_URL',     http: 200, deviceMayDelete: false, desc: 'Podpisany adres zapisu. Urządzenie wysyła plik i robi COMMIT.' },
    { code: 'ACCEPTED',       http: 200, deviceMayDelete: true,  desc: 'Nagranie przyjęte po COMMIT.' },
    { code: 'DUPLICATE',      http: 200, deviceMayDelete: true,  desc: 'To nagranie przyjęto już wcześniej.' },
    { code: 'DEVICE_REVOKED', http: 401, deviceMayDelete: false, desc: 'Token nieznany albo unieważniony.' },
    { code: 'FORBIDDEN_FIELD', http: 422, deviceMayDelete: false, desc: 'Żądanie zawiera pole z listy fields.forbidden.' },
    { code: 'HASH_MISMATCH',  http: 422, deviceMayDelete: false, desc: 'Skrót pliku w Storage nie zgadza się z INIT. Wysyłka do powtórzenia.' },
    { code: 'RETRY_LATER',    http: 503, deviceMayDelete: false, desc: 'Chwilowa niedostępność. Urządzenie ponawia przy kolejnym zrzucie.' },
    { code: 'OK',             http: 200, deviceMayDelete: false, desc: 'Zgłoszenie obecności (CHECKIN, CHECKOUT) przyjęte. Pole update zawiera ofertę aktualizacji albo null.' },
  ],
  status: 'STABLE',
};

/**
 * Profil zabezpieczeń urządzenia (B1, #355; VOICE-DEVICE-SECURITY). Z tego obiektu silver-care-devices
 * generuje check-secure-config i politykę adresów firmware'u (device-protocol.json → security).
 * Decyzje Michała: D3 i D11 (2026-11-27), profil produkcyjny i hosty (2026-11-30).
 */
export const DEVICE_SECURITY = {
  secureBoot: { version: 2, scheme: 'RSA3072', signing: 'OFFLINE', testKeySeparate: true },        // DEV-SEC-02, D11
  flashEncryption: { algorithm: 'XTS_AES_256', productionMode: 'RELEASE', testMode: 'DEVELOPMENT' }, // DEV-SEC-01, D3
  nvsEncryption: true,                                                                                // DEV-SEC-03
  romDownload: 'SECURE_DOWNLOAD',                                                                     // DEV-SEC-04
  serviceCommandsInRelease: false,                                                                    // DEV-SEC-05
  partitions: { tableOffset: 0x10000, appSlotBytes: 0x280000, recordingsBytes: 0x2E0000 },
  imageBudget: 0.75,
  buildProfile: { optimization: 'SIZE', caBundle: 'COMMON', pinnedCertificates: false },
  hosts: {
    production: { api: 'www.silvercare.space', upload: 'zccmhfqnjhcsisxsrqzs.supabase.co' },
    staging:    { api: 'silver-care-staging.vercel.app', upload: 'faxqprsdxqfsivfctklj.supabase.co', vercelProtectionBypass: 'DEV_BUILD_ONLY' },
  },
  redirects: 'FORBIDDEN',
  oneImageForAllEnvironments: true,  // środowisko wybiera PROVISION
  status: 'PLANNED',
};

/**
 * Cele syntetyczne dla narzędzi deweloperskich, testów i automatów agentów (SEC-DEV-TARGET-GUARD, #375, NFR-SEC-08).
 * Skrypty (setup-e2e-users, sc-clean-db), testy DB i E2E oraz auto-issue łączą się tylko z tymi celami
 * i sprawdzają to przed pierwszym połączeniem. Decyzja Michała 2026-12-04: wyłącznie lokalny Supabase
 * (supabase/config.toml), żaden projekt zdalny — także staging — nie jest celem syntetycznym.
 */
export const SYNTHETIC_TARGETS = {
  hosts: ['127.0.0.1', 'localhost'],
  apiPorts: [54321],
  dbPorts: [54322],
  remoteProjects: [],
  onViolation: 'REFUSE_BEFORE_CONNECT',
  status: 'PLANNED',
};

export const OAUTH_CONFIG = {
  provider: 'POLAR',
  tokenEndpoint: 'https://polarremote.com/v2/oauth2/token',
  scope: 'accesslink.read_all',
  authHeader: 'Basic base64(client_id:client_secret)',
  note: 'Wymiana kodu na token wymaga nagłówka Authorization z zakodowanymi danymi klienta, a nie parametrów w ciele żądania. To był punkt, na którym zatrzymał się wcześniejszy proof of concept.',
};
