// WYGENEROWANE z contracts/ przez tools/sc-codegen.mjs — nie edytuj ręcznie.

export const TRANSCRIPT_STREAMS = [
  {
    "id": "MEDICAL",
    "order": 1,
    "destination": "daily_logs.raw_data",
    "reachesLLM": false,
    "audience": [
      "nurse",
      "org_admin"
    ],
    "desc": "Leki, diagnozy, wyniki badań, parametry życiowe zestawiane w celu oceny kondycji.",
    "rule": "Usuwane z transkryptu PRZED wysłaniem do LLM. Zapisywane wyłącznie w brudnopisie personelu."
  },
  {
    "id": "DISCOMFORT",
    "order": 2,
    "destination": "daily_logs.raw_data + daily_reports.draft",
    "reachesLLM": true,
    "audience": [
      "nurse",
      "org_admin"
    ],
    "desc": "Zdarzenia naruszające godność: wymioty, biegunka, nietrzymanie.",
    "rule": "Oryginał zostaje w brudnopisie. Do raportu trafia wyłącznie ogólny opis dyskomfortu."
  },
  {
    "id": "BEHAVIORAL",
    "order": 3,
    "destination": "daily_reports.draft",
    "reachesLLM": true,
    "audience": [
      "nurse",
      "org_admin",
      "legal_guardian",
      "family"
    ],
    "desc": "Zachowanie, nastrój, apetyt, udział w zajęciach.",
    "rule": "Podstawa raportu dla bliskich."
  }
] as const;

export const MEDICAL_CATEGORIES = [
  {
    "id": "medication",
    "desc": "Nazwy leków, dawki, pory podania, plany terapeutyczne."
  },
  {
    "id": "diagnosis",
    "desc": "Rozpoznania, historie chorób, jednostki chorobowe."
  },
  {
    "id": "test_result",
    "desc": "Wyniki badań laboratoryjnych i obrazowych."
  },
  {
    "id": "vital_sign",
    "desc": "Ciśnienie, poziom cukru, EKG, saturacja — parametry oceniające kondycję organizmu."
  },
  {
    "id": "clinical_advice",
    "desc": "Zalecenia lekarskie, zmiany terapii."
  }
] as const;

export const PIPELINE_STAGES = [
  {
    "id": "CAPTURE",
    "actor": "nurse",
    "input": "audio oraz resident_id (UUID) wyłącznie w trybie o podopiecznym",
    "output": "nagranie źródłowe",
    "desc": "Tryb APP zachowuje podopiecznego wybranego przed nagraniem. APP_GENERAL i DEVICE przyjmują nagranie głosowe do przypisania fragmentów."
  },
  {
    "id": "TRANSCRIBE",
    "actor": "system",
    "input": "audio",
    "output": "transkrypt tekstowy",
    "desc": "Transkrypcja bez kontekstu tożsamości."
  },
  {
    "id": "ASSIGN",
    "actor": "nurse",
    "automaticActor": "system",
    "input": "fragment transkryptu + rejestr tej placówki",
    "output": "zakres fragmentu i źródło przypisania albo kolejka wyjątków",
    "desc": "Serwer przypisuje jedno spójne dopasowanie na potrzeby szkicu. Personel rozstrzyga wyjątki. Fragment o nieustalonym zakresie czeka przed CLASSIFY."
  },
  {
    "id": "CLASSIFY",
    "actor": "system",
    "input": "transkrypt",
    "output": "trzy strumienie",
    "desc": "Rozdział na MEDICAL / DISCOMFORT / BEHAVIORAL przed wejściem do LLM."
  },
  {
    "id": "REDACT",
    "actor": "system",
    "input": "strumień MEDICAL",
    "output": "transkrypt bez danych medycznych",
    "desc": "Usunięcie fragmentów medycznych. Nieodwracalne dla ścieżki LLM."
  },
  {
    "id": "GENERATE",
    "actor": "llm",
    "input": "transkrypt zredagowany, anonimowy",
    "output": "draft raportu",
    "desc": "Model nie zna tożsamości i nie widzi danych medycznych."
  },
  {
    "id": "REJOIN",
    "actor": "edge_function",
    "input": "draft + resident_id",
    "output": "daily_reports (draft)",
    "desc": "Złączenie z tożsamością w pamięci, przed zapisem."
  },
  {
    "id": "APPROVE",
    "actor": "nurse",
    "input": "draft",
    "output": "daily_reports (published)",
    "desc": "Publikacja wymaga człowieka. Dopiero wtedy RLS odsłania raport bliskim."
  }
] as const;

export const VOICE_RETENTION = {
  "table": "voice_draft_notes",
  "storageBucket": "voice-recordings",
  "ttlDays": 30,
  "minDays": 7,
  "maxDays": 90,
  "scope": "organization",
  "settingsResource": "voice_retention_settings",
  "setBy": [
    "org_admin:own",
    "super_admin"
  ],
  "deletes": [
    "plik nagrania i transkrypty w voice-recordings",
    "wiersz voice_draft_notes",
    "voice_captures i jego voice_segments",
    "pozycje voice_assignment_queue tego nagrania"
  ],
  "keeps": [
    "daily_reports",
    "daily_logs",
    "voice_sanitized_events",
    "operational_reports"
  ],
  "auditChange": true,
  "enforcedBy": "cron bazodanowy",
  "status": "STABLE"
} as const;

export const AI_PROVENANCE_FIELDS = [
  "ai_model",
  "ai_prompt_version",
  "ai_generated_at",
  "approved_by",
  "approved_at"
] as const;

export const AI_FEEDBACK_CATEGORIES = [
  "medical_error",
  "hallucination",
  "privacy_violation",
  "tone_violation",
  "mdr_violation"
] as const;

export const PROMPT_VERSION = "v2.1.0-mdr-eu-dpa" as const;

export const CAPTURE_SOURCES = [
  {
    "id": "APP",
    "residentId": "AT_CAPTURE",
    "author": "Sesja zalogowanego użytkownika",
    "desc": "Aplikacja: podopieczny wybrany przed nagraniem (SC-NUR-02)."
  },
  {
    "id": "APP_GENERAL",
    "residentId": "AT_ASSIGN",
    "author": "Sesja zalogowanego użytkownika",
    "desc": "Aplikacja: nagranie ogólne bez wstępnego zakresu (SC-NUR-19)."
  },
  {
    "id": "DEVICE",
    "residentId": "AT_ASSIGN",
    "author": "Deklaracja z przedstawienia na początku sesji urządzenia (DEVICE_INGEST_PROTOCOL.authorship)",
    "desc": "Urządzenie z ekranem tylko ze stanem, bez treści nagrań i nazwisk, M5Stack StickS3 (SC-NUR-17)."
  }
] as const;

export const RESIDENT_ASSIGNMENT = {
  "appliesTo": [
    "APP",
    "APP_GENERAL",
    "DEVICE"
  ],
  "selectedResidentReview": {
    "source": "APP",
    "outcomes": [
      "RESIDENT",
      "UNASSIGNABLE"
    ],
    "rule": "Spójny fragment pozostaje przy podopiecznym wybranym w aplikacji. Sprzeczne lub niejednoznaczne wskazanie czeka na decyzję przed klasyfikacją. Rozstrzygnięcie zachowuje wybranego podopiecznego i autora sesji albo wyłącza fragment z przetwarzania."
  },
  "captureResource": "voice_captures",
  "segmentResource": "voice_segments",
  "queueResource": "voice_assignment_queue",
  "suggestedBy": "server",
  "llmIdentifies": false,
  "matchOn": [
    "nazwisko podopiecznego",
    "numer pokoju (rooms.number)",
    "etykieta łóżka (beds.label)"
  ],
  "matchScope": "Wyłącznie rejestr placówki z uwierzytelnionej sesji lub zweryfikowanego źródła nagrania.",
  "autoAssign": {
    "actor": "system",
    "condition": "SINGLE_CONSISTENT_REGISTRY_MATCH",
    "output": "DRAFT_ONLY"
  },
  "facilityScope": "Wyłącznie jawna sprawa placówki. Brak podopiecznego pozostaje nieustalonym zakresem.",
  "reviewReasons": [
    "NO_MATCH",
    "MULTIPLE_MATCHES",
    "CONFLICTING_EVIDENCE",
    "MIXED_SEGMENT",
    "NO_AUTHOR",
    "TIME_UNCERTAIN"
  ],
  "authorAttribution": [
    "AUTHENTICATED_SESSION",
    "DECLARED_SESSION",
    "MANUAL_SEGMENT_CORRECTION",
    "UNKNOWN"
  ],
  "confirmedBy": [
    "nurse:shift_lead",
    "org_admin:own"
  ],
  "outcomes": [
    "RESIDENT",
    "FACILITY",
    "UNASSIGNABLE"
  ],
  "onUnconfirmed": "HOLD_BEFORE_CLASSIFY",
  "onUnassignable": "Fragment pozostaje w chronionym źródle do upływu VOICE_RETENTION i jest wyłączony z raportów oraz zadań.",
  "afterDecision": "Pozycja znika z kolejki po rozstrzygnięciu wszystkich wyjątków, zamknięciu jako nie do przypisania lub zapisie podziału.",
  "sourceReview": {
    "requiredAal": "aal2",
    "facilityRole": "org_admin",
    "shiftLeadRole": "nurse",
    "timeModes": [
      "SHIFT_ONLY",
      "VERIFIED_START"
    ],
    "bases": [
      "ROSTER_VERIFIED",
      "SOURCE_VERIFIED",
      "STAFF_CONFIRMED"
    ],
    "sourceReasons": [
      "TIME_UNCERTAIN",
      "MIXED_SEGMENT"
    ],
    "auditActions": [
      "VOICE_SEGMENT_TIME_CORRECTED",
      "VOICE_SEGMENT_SPLIT"
    ],
    "childStates": [
      "WAITING",
      "PROCESSING",
      "READY",
      "UNAVAILABLE"
    ],
    "splitParentStatus": "SPLIT",
    "splitMaxParts": 12,
    "maxAudioBytes": 26214400,
    "queuePageSize": 50,
    "timeReference": "SHIFT_POLICY.timezone"
  },
  "oneRecordingOneResident": false,
  "oneSegmentOneResident": true,
  "audit": "audit_logs: identyfikator fragmentu, metoda i czas przypisania, identyfikatory poprzedniego i nowego przypisania oraz osoba przy korekcie ręcznej.",
  "status": "STABLE"
} as const;

export const STT_SPEECH_GATE = {
  "stage": "TRANSCRIBE",
  "providers": [
    "GROQ",
    "PRIVATE_EOG_VPS"
  ],
  "request": {
    "responseFormat": "verbose_json",
    "temperature": 0
  },
  "noSpeechProbMax": 0.5,
  "missingNoSpeechProb": {
    "mode": "PHRASE_FILTER_ONLY",
    "allowedData": "SYNTHETIC_ONLY"
  },
  "realDataAcceptance": {
    "noSpeechSignal": [
      "no_speech_prob w każdym segmencie",
      "udokumentowany VAD (np. faster-whisper vad_filter) przed modelem"
    ],
    "trial": [
      "cisza",
      "cicha mowa z odległości noszenia na piersi"
    ],
    "pendingFor": [
      "PRIVATE_EOG_VPS"
    ]
  },
  "phraseMatch": "WHOLE_TRANSCRIPT_NORMALIZED",
  "hallucinationPhrases": [
    "dziękuję",
    "dziękuję bardzo",
    "dzięki",
    "dzięki za oglądanie",
    "dziękuję za oglądanie",
    "dziękuję za uwagę",
    "napisy stworzone przez społeczność amara.org",
    "zapraszam do subskrypcji"
  ],
  "noSpeechState": "NO_SPEECH",
  "logCode": "VOICE_STT_NO_SPEECH",
  "status": "PROPOSED"
} as const;

export const OPERATIONAL_REPORT_ENGINE = {
  "moduleKey": "module_voice_and_reports",
  "delegationFlagKey": "allow_org_admin_report_config",
  "sanitizedEventResource": "voice_sanitized_events",
  "proposalsResource": "voice_segment_proposals",
  "configResource": "organization_report_configs",
  "reportResource": "operational_reports",
  "captureScopes": {
    "APP": [
      "resident"
    ],
    "APP_GENERAL": [
      "resident",
      "facility"
    ],
    "DEVICE": [
      "resident",
      "facility"
    ]
  },
  "defaultCategories": [
    {
      "code": "audit_operational",
      "label": "Raport audytowy",
      "defaultSchedule": "daily",
      "defaultSections": [
        "summary",
        "events",
        "action_items"
      ],
      "defaultRecipientRoles": [
        "org_admin"
      ],
      "requiresApproval": true,
      "defaultRetentionDays": 365
    },
    {
      "code": "technical_maintenance",
      "label": "Raport dla działu technicznego",
      "defaultSchedule": "daily",
      "defaultSections": [
        "summary",
        "events",
        "locations",
        "action_items"
      ],
      "defaultRecipientRoles": [
        "org_admin",
        "nurse"
      ],
      "requiresApproval": true,
      "defaultRetentionDays": 365
    },
    {
      "code": "catering_kitchen",
      "label": "Raport o kuchni i cateringu",
      "defaultSchedule": "daily",
      "defaultSections": [
        "summary",
        "events",
        "action_items"
      ],
      "defaultRecipientRoles": [
        "org_admin",
        "nurse"
      ],
      "requiresApproval": true,
      "defaultRetentionDays": 365
    }
  ],
  "reportRetention": {
    "defaultDays": 365,
    "minDays": 30,
    "maxDays": 1825,
    "scope": "organization_category",
    "configuredBy": [
      "super_admin",
      "org_admin:own"
    ],
    "enforcedBy": "cleanup_expired_operational_reports"
  },
  "onResidentErasure": "REVERT_TO_DRAFT_OR_NO_DATA",
  "allowedSchedules": [
    "manual",
    "per_shift",
    "daily",
    "weekly"
  ],
  "allowedSections": [
    "summary",
    "events",
    "locations",
    "action_items",
    "source_quotes"
  ],
  "allowedRecipientRoles": [
    "org_admin",
    "nurse"
  ],
  "forbiddenRecipientRoles": [
    "family",
    "legal_guardian"
  ],
  "categoryCreatedBy": [
    "super_admin"
  ],
  "categoryConfiguredBy": [
    "super_admin",
    "org_admin:own"
  ],
  "sanitizedEventCreatedBy": "service_role_pipeline",
  "reportGeneratedBy": "service_role_pipeline",
  "reportApprovedBy": [
    "org_admin:own",
    "nurse:own"
  ],
  "writePathPolicy": "RPC_ONLY",
  "blockImpersonation": true,
  "superAdminReadsReportContent": false,
  "medicalStreamExcluded": true,
  "excludeOperationalFactsFromFamilyReport": true,
  "noFabricationOnEmpty": true,
  "maskBeforeLlm": [
    "pesel",
    "phone",
    "email",
    "resident_name",
    "room_number",
    "bed_label"
  ],
  "draftRetentionLinkPolicy": "SET_NULL_ON_DRAFT_EXPIRY",
  "deleteStrategy": "ARCHIVE_NOT_DELETE",
  "auditActions": {
    "categoryUpsert": "ORG_REPORT_CATEGORY_UPSERTED",
    "configUpdate": "ORG_REPORT_CONFIG_UPDATED",
    "reportGenerate": "OPERATIONAL_REPORT_GENERATED",
    "reportApprove": "OPERATIONAL_REPORT_APPROVED"
  },
  "status": "STABLE"
} as const;

