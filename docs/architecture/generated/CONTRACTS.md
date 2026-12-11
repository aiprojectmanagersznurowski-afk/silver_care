# Kontrakty Silver Care — wygenerowane

Ten plik powstaje z `contracts/`. Nie edytuj go ręcznie.

## Role (5)

| Rola | Nazwa | Zakres | Opis |
|---|---|---|---|
| `super_admin` | Administrator platformy | GLOBAL | Operator platformy Silver Care. Zarządza placówkami, nie czyta treści opieki. |
| `org_admin` | Kierownik placówki | ORGANIZATION | Administrator placówki. Zarządza pensjonariuszami, personelem i powiązaniami rodzin. |
| `nurse` | Personel opiekuńczy | ORGANIZATION | Personel opiekuńczy. Tworzy notatki, zatwierdza raporty. |
| `legal_guardian` | Opiekun prawny | RESIDENT | Opiekun prawny. JEDYNA rola po stronie bliskich, która może wyrazić zgodę na przetwarzanie danych o zdrowiu. |
| `family` | Członek rodziny | RESIDENT | Członek rodziny. Odbiorca raportów. NIE może wyrażać ani cofać zgód. |

**Zgodę na dane o zdrowiu mogą wyrazić:** `resident_self`, `legal_guardian`. Rola `family` świadomie poza tą listą (ADR-003).

## Granica MDR — co widzą bliscy (ADR-005, wariant B)

| Metryka | Jednostka | Rodzaj |
|---|---|---|
| `steps_total` | kroki | BEHAVIORAL |
| `active_minutes` | minuty | BEHAVIORAL |
| `sleep_duration_min` | minuty | BEHAVIORAL |
| `sleep_start_time` | godzina | BEHAVIORAL |
| `sleep_end_time` | godzina | BEHAVIORAL |

**Ukryte przed bliskimi (12 pól fizjologicznych):** `heart_rate_bpm`, `resting_heart_rate_bpm`, `min_heart_rate_bpm`, `max_heart_rate_bpm`, `avg_heart_rate_bpm`, `hrv_ms`, `breathing_rate`, `ans_charge`, `recovery_score`, `sleep_score`, `nightly_recharge_status`, `continuity_class`.

Dane są zbierane i dostępne personelowi. Zakaz dotyczy prezentacji bliskim, nie przechowywania.

## Potok głosowy

| Etap | Wykonawca | Wejście | Wyjście |
|---|---|---|---|
| CAPTURE | nurse | audio oraz resident_id (UUID) wyłącznie w trybie o podopiecznym | nagranie źródłowe |
| TRANSCRIBE | system | audio | transkrypt tekstowy |
| ASSIGN | nurse | fragment transkryptu + rejestr tej placówki | zakres fragmentu i źródło przypisania albo kolejka wyjątków |
| CLASSIFY | system | transkrypt | trzy strumienie |
| REDACT | system | strumień MEDICAL | transkrypt bez danych medycznych |
| GENERATE | llm | transkrypt zredagowany, anonimowy | draft raportu |
| REJOIN | edge_function | draft + resident_id | daily_reports (draft) |
| APPROVE | nurse | draft | daily_reports (published) |

## Powiadomienia (16)

| ID | Wyzwalacz | Odbiorca | Kanały |
|---|---|---|---|
| F1 | `daily_report_published` | FAMILY | SMS, EMAIL |
| F2 | `invitation_sent` | FAMILY | EMAIL |
| F3 | `access_revoked` | FAMILY | EMAIL |
| S1 | `missing_note_evening` | NURSE | IN_APP |
| S2 | `voice_sync_completed` | NURSE | IN_APP |
| S3 | `family_message_received` | ORG_ADMIN | IN_APP |
| A1 | `device_sync_stale` | ORG_ADMIN | IN_APP, EMAIL |
| A2 | `consent_expiring` | ORG_ADMIN | EMAIL |
| A4 | `capacity_limit_exceeded` | ORG_ADMIN | IN_APP, EMAIL |
| A5 | `capacity_limit_exceeded` | SUPER_ADMIN | IN_APP, EMAIL |
| A6 | `voice_device_not_returned` | DEVICE_ALERT_RECIPIENT | SMS |
| A7 | `voice_device_revoked_seen` | ORG_ADMIN | IN_APP, EMAIL |
| A8 | `voice_device_not_returned` | ORG_ADMIN | IN_APP |
| A9 | `voice_device_alert_sms_failed` | ORG_ADMIN | EMAIL |
| A3 | `ingest_rejected_repeatedly` | ORG_ADMIN | EMAIL |
| X1 | `access_denied_threshold` | SUPER_ADMIN | EMAIL |

**Zakazane wyzwalacze:** `steps_below_threshold`, `heart_rate_anomaly`, `sleep_quality_drop`, `no_activity_detected` — powiadomienie oparte na metryce czyni system narzędziem monitorowania stanu.

## Rejestr pokoi i łóżek (ADR-012)

Hierarchia: organization → floor → room → bed

| Guard | Reakcja na naruszenie |
|---|---|
| `bed_single_occupant` | REJECT |
| `resident_single_bed` | REJECT |
| `inactive_bed_no_assign` | REJECT |
| `archived_resident_no_assign` | REJECT |

W danym momencie co najwyżej jedno przypisanie z unassigned_at = NULL na dane bed_id, i co najwyżej jedno na dane resident_id. Jedno łóżko, jeden aktywny pensjonariusz. Jeden pensjonariusz, jedno aktywne łóżko.

## Autonomia agentów (ADR-010)

| Klasa | Tryb | Kiedy |
|---|---|---|
| `AUTO` | DECIDE_AND_CONTINUE | Decyzja techniczna, odwracalna, bez wpływu na dane osobowe i granice prawne. |
| `AUTO_LOGGED` | DECIDE_AND_RECORD | Decyzja projektowa o trwałych skutkach, ale odwracalna i mieszcząca się w kontrakcie. |
| `ESCALATE` | STOP_AND_ASK | Decyzja nieodwracalna, wiążąca prawnie albo zmieniająca granice bezpieczeństwa. |

**Zawsze pytają człowieka:** `contract_change`, `mdr_boundary`, `medical_category`, `consent_or_legal`, `external_provider`, `gate_relaxation`, `irreversible_data_op`, `production_deploy`, `source_contradiction`.

## System projektowy (ADR-011)

Krój: `-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif`

Bazowy rozmiar 14px · minimalny kontrast 4.5:1 · cel dotykowy 38px

## Wymagania (81)

| ID | Domena | Ryzyko | Treść |
|---|---|---|---|
| ORG-ISOLATION | tenancy | HIGH | Każda placówka ma własny organization_id, a wszystkie polityki RLS izolują do niego dane. |
| ORG-PROVISION | tenancy | MEDIUM | Utworzenie placówki tworzy pierwszego org_admin i wysyła mu zaproszenie. |
| SUP-IMPERSONATION | tenancy | HIGH | Super admin może działać jako administrator placówki w celu diagnostyki. |
| SUP-IAM-PANEL | tenancy | HIGH | Super admin (Power Admin) posiada panel do zarządzania uprawnieniami, rolami użytkowników i ogólnym dostępem do systemu. |
| SUP-FEATURE-FLAGS | tenancy | HIGH | Administrator platformy włącza i wyłącza duże moduły systemowe oraz flagi delegacji uprawnień per placówka z pełnym egzekwowaniem w UI, API, Server Actions i RLS, bez wpływu na niewyłączalny Rdzeń (w tym obowiązkowy rejestr audytowy RODO). |
| SUP-GLOBAL-AI-CONFIG | infra | HIGH | Administrator platformy przełącza globalnego dostawcę transkrypcji STT (UpCloud lub Groq) oraz automatyczny fallback do Groq w widoku /admin/global-config przez atomowe RPC bez sekretów w bazie, z zachowaniem czasów segmentów i zatrzymaniem przed LLM przy błędzie redakcji. |
| ADM-RESIDENT-ADD | residents | HIGH | Administrator dodaje pensjonariusza, przypisuje bliskich i przypisuje łóżko. |
| ADM-FACILITY-MANAGE | facility | MEDIUM | Administrator zarządza rejestrem pokoi i łóżek placówki. |
| ADM-BED-ASSIGNMENT | facility | HIGH | Jedno łóżko ma co najwyżej jednego aktywnego pensjonariusza; jeden pensjonariusz ma co najwyżej jedno aktywne łóżko. |
| ADM-FACILITY-OCCUPANCY | facility | MEDIUM | Administrator widzi obłożenie pokoi bez ręcznego liczenia. |
| ADM-INVITE | residents | HIGH | Zaproszenie dla bliskiego jest bezpieczne i nie ujawnia danych osobowych. |
| NUR-SHIFT-CONFIG | staff | MEDIUM | Kierownik placówki definiuje 2 albo 3 zmiany na dobę w strefie Europe/Warsaw i układa grafik: kto pracuje na zmianie. |
| NUR-SHIFT-LEAD | staff | HIGH | Kierownik zmiany to osoba z personelu opiekuńczego wyznaczona w grafiku, z dodatkowymi uprawnieniami wyłącznie na swojej zmianie. |
| NUR-TASKS | staff | HIGH | Zadania zmiany (dla podopiecznego albo placówki) przechodzą akceptację planu przez kierownika zmiany i są rozliczane jako wykonane, anulowane z powodem albo przeniesione na kolejną zmianę. |
| NUR-SHIFT-PLAN-PRINT | staff | HIGH | Kierownik zmiany drukuje zaakceptowany plan pracy zmiany, aby opiekunki pracowały bez obsługi komputera. |
| NUR-TASKS-VOICE-COMPLETION | staff | HIGH | Kierownik placówki albo właściwej zmiany może rozliczyć istniejące zadanie na podstawie zredagowanej podpowiedzi głosowej. |
| NUR-SHIFT-CLOSURE | staff | HIGH | Kierownik rozlicza zmianę i zatwierdza wersję przekazania lub aneksu, kończąc jej obieg. Następna zmiana korzysta z listy zadań lub wydruku zatwierdzonego planu. |
| ADM-RESIDENT-CARD-TASKS | residents | MEDIUM | Karta podopiecznego ma sekcję „Zadania” z otwartymi i niedawno wykonanymi zadaniami podopiecznego. |
| ADM-CARE-PLAN-TASKS | residents | HIGH | Zadania standardowe pochodzą z szablonów planu opieki definiowanych przez placówkę, a nie z rekomendacji systemu. |
| ADM-CAPACITY-LIMIT | facility | HIGH | Limit miejsc placówki (liczba łóżek = maks. liczba aktywnych podopiecznych) ustala wyłącznie super admin; kierownik może go przekroczyć po potwierdzeniu, a przekroczenie powiadamia kierownika i super admina. |
| ADM-RESIDENT-FUNDING | residents | HIGH | Kierownik placówki zapisuje źródło finansowania pobytu podopiecznego, oddzielnie od źródła pozyskania. |
| ADM-RESIDENT-PHOTO | residents | HIGH | Zdjęcie podopiecznego jest przechowywane prywatnie i dostępne wyłącznie osobom uprawnionym do danych tego podopiecznego. |
| ADM-RESIDENT-CARD-VISIBILITY | residents | HIGH | Wspólna karta podopiecznego dla personelu pokazuje każdej roli wyłącznie sekcje z zasobów, które ta rola może czytać według macierzy uprawnień. |
| ADM-ARCHIVE | residents | HIGH | Archiwizacja odcina dostęp bliskim bez niszczenia śladu audytowego. |
| SEC-MFA-STAFF | security | HIGH | Personel potwierdza drugi składnik przed dostępem do chronionych danych i operacji. Konta rodzin logują się bez drugiego składnika. |
| SEC-SESSION | security | MEDIUM | Użytkownik zarządza swoimi sesjami, a sesje personelu wygasają po bezczynności. |
| CONSENT-GRANTOR | consent | HIGH | Zgodę na przetwarzanie danych o zdrowiu może wyrazić wyłącznie pensjonariusz lub jego opiekun prawny. |
| CONSENT-REVOKE | consent | HIGH | Cofnięcie zgody natychmiast zatrzymuje przetwarzanie w danym celu. |
| CONSENT-LEDGER-IMMUTABLE | consent | HIGH | Rejestr zgód jest niezmienialny. |
| MDR-NO-PHYSIO-TO-FAMILY | presentation | HIGH | Bliscy widzą metryki behawioralne; parametry fizjologiczne nie mają ścieżki do portalu rodziny. |
| MDR-NO-INTERPRETATION | presentation | HIGH | System opisuje fakty o zachowaniu i nie ocenia stanu zdrowia. |
| MDR-NO-METRIC-ALARM | presentation | HIGH | Żadna metryka nie wyzwala powiadomienia. |
| MDR-VOCABULARY | presentation | MEDIUM | W warstwie widocznej dla użytkownika nie występuje słowo „pacjent" ani język kliniczny. |
| UI-FOUR-STATES | presentation | MEDIUM | Każdy komponent prezentujący dane ma cztery stany. |
| UI-ACCESSIBILITY | presentation | MEDIUM | Interfejs spełnia WCAG 2.1 na poziomie AA. |
| UI-TERMINOLOGY | presentation | MEDIUM | Ta sama rzecz nazywa się w całym interfejsie tak samo, według słownika UI_TERMINOLOGY. |
| UI-TEMPLATE-ALIGNMENT | presentation | MEDIUM | Interfejs używa komponentów, układu i wygladu szablonu shadcn-admin (styl nova) — promień, cień, odstępy, jeden styl przycisków i filtrów — z tekstem min. 14px i celem dotykowym 38px (ADR-016, ADR-018), z tokenami generowanymi z kontraktu. |
| VOICE-ZERO-GUESSING | voice | HIGH | Model raportowy nigdy nie ustala tożsamości podopiecznego z nagrania. |
| VOICE-MEDICAL-STRIP | voice | HIGH | Dane medyczne są usuwane z transkryptu przed wysłaniem do modelu. |
| VOICE-DRAFT-ISOLATION | voice | HIGH | Brudnopis personelu jest niedostępny dla bliskich. |
| VOICE-RETENTION | voice | MEDIUM | Surowe nagrania są usuwane po terminie retencji placówki, domyślnie po trzydziestu dniach. |
| VOICE-STT-NO-FABRICATION | voice | HIGH | Transkrypcja nie zamienia ciszy ani niezrozumiałego dźwięku w tekst notatki: brak mowy jest jawnym stanem, a nie sfabrykowanym faktem. |
| VOICE-OFFLINE | voice | MEDIUM | Dyktafon działa bez łączności i synchronizuje się po jej odzyskaniu. |
| VOICE-FOLLOWUP | voice | MEDIUM | Przy zbyt ubogiej notatce asystent dopytuje zamiast uzupełniać treść samodzielnie. |
| VOICE-DEVICE-INGEST | voice | HIGH | Urządzenie z ekranem tylko ze stanem (bez treści nagrań i nazwisk) przekazuje nagrania przez uwierzytelniony, idempotentny protokół z potwierdzeniem odbioru i czasem serwera. |
| VOICE-RESIDENT-ASSIGN | voice | HIGH | Serwer przypisuje zakres fragmentu nagrania, a kierownik rozstrzyga wyjątki, koryguje autora i czas oraz dzieli materiał mieszany. |
| VOICE-DEVICE-REGISTRY | voice | MEDIUM | Kierownik placówki prowadzi rejestr urządzeń placówki. Urządzenia są wspólne: przedstawienie określa deklarowanego autora sesji, a wpis wydania jest opcjonalną ewidencją sprzętu. |
| VOICE-DEVICE-SECURITY | voice | HIGH | Urządzenie z prawdziwymi danymi działa w profilu zabezpieczeń z DEVICE_SECURITY: Secure Boot V2, szyfrowanie flash i NVS, Secure Download, bez poleceń serwisowych. |
| VOICE-DEVICE-CHECKIN | voice | MEDIUM | Urządzenie w stacji zgłasza obecność (CHECKIN) i opcjonalnie wyjęcie ze stacji (CHECKOUT). Serwer liczy urządzenia w stacji wyłącznie ze zgłoszeń, bez danych osobowych. |
| VOICE-DEVICE-RETURN-ALERT | voice | HIGH | Gdy aktywne urządzenie nie wróciło do stacji po zmianie, alert z etykietami urządzeń trafia SMS-em na wskazane numery (A6) i w aplikacji do Kierownika placówki (A8). Treść alertu nie zawiera danych osobowych ani linku. |
| VOICE-DEVICE-FIRMWARE-UPDATE | voice | HIGH | Firmware aktualizuje się przez Wi-Fi w stacji obrazem podpisanym offline, z pierścieniami wdrożenia i cofnięciem po nieudanym starcie. Placówka nie może wstrzymać aktualizacji bezpieczeństwa (CRA, decyzja Michała z 2026-12-04). |
| REPORT-APPROVAL | reports | HIGH | Raport trafia do bliskich dopiero po zatwierdzeniu przez personel. |
| REPORT-AI-FEEDBACK | reports | MEDIUM | Personel może zgłosić błąd w raporcie wygenerowanym przez AI. |
| VOICE-DOCK-REPORTS | reports | HIGH | Potok głosowy w module module_voice_and_reports zapisuje po etapie ASSIGN i REDACT niemutowalne, zanonimizowane zdarzenia (voice_sanitized_events) i kieruje je do konfigurowalnych per placówka kategorii raportów operacyjnych (organization_report_configs, operational_reports) bez ujawniania strumienia MEDICAL ani dopuszczania ról bliskich. |
| OPERATIONAL-REPORT-TASK-GROUPS | reports | HIGH | Działania z raportu operacyjnego są propozycjami, które Kierownik placówki może edytować, przypisać do aktywnej grupy zadaniowej własnej placówki lub odrzucić; zatwierdzone zadania trafiają atomowo do kolejki grupy z linkiem do raportu źródłowego i ochroną przed duplikacją. |
| INT-CORE-DECOUPLED | integration | HIGH | Identyfikatory zewnętrzne nie występują na tabelach rdzenia. |
| INT-INGEST-PRECONDITIONS | integration | HIGH | Ingest zapisuje dane wyłącznie przy spełnieniu wszystkich warunków wstępnych. |
| INT-NORMALIZATION | integration | MEDIUM | Dane dostawcy są normalizowane do pól kanonicznych. |
| INT-SYNC-STALENESS | integration | MEDIUM | Brak synchronizacji dłuższy niż próg jest komunikowany opisowo. |
| FAM-ONBOARDING | family | MEDIUM | Bliski zakłada konto z zaproszenia i akceptuje zgody. |
| FAM-DASHBOARD | family | MEDIUM | Bliski widzi najnowszy zatwierdzony raport dnia. |
| FAM-MULTI-RESIDENT | family | MEDIUM | Bliski powiązany z kilkoma pensjonariuszami przełącza kontekst. |
| FAM-MESSAGES | family | MEDIUM | Bliski zostawia wiadomość dla kierownika / administratora placówki bez dzwonienia na dyżurkę. |
| FAM-AGENDA | family | MEDIUM | Bliski widzi plan dnia pensjonariusza. |
| FAM-AGENDA-NO-MEDICAL | family | HIGH | Plan dnia widoczny dla bliskich nie zawiera treści medycznych. |
| FAM-RESIDENT-DATA-MINIMIZATION | family | HIGH | Bliscy odczytują dane podopiecznego wyłącznie przez wąskie RPC z jawną listą kolumn, bez dostępu do tabeli residents. |
| NUR-BOARD | staff | MEDIUM | Personel widzi tablicę pensjonariuszy ze statusem notatek. |
| NUR-AGENDA | staff | MEDIUM | Personel zarządza planem dnia placówki. |
| NTF-REPORT-READY | notifications | MEDIUM | Bliscy otrzymują powiadomienie o dostępności raportu. |
| NTF-NO-PII | notifications | HIGH | Treść powiadomienia nie zawiera danych osobowych ani zdrowotnych. |
| SEC-NO-PII-LOGS | security | HIGH | Dane osobowe i zdrowotne nie trafiają do logów ani do monitoringu. |
| SEC-DEV-TARGET-GUARD | security | HIGH | Skrypty deweloperskie, testy bazodanowe i E2E oraz automaty agentów łączą się wyłącznie z celami z SYNTHETIC_TARGETS; sprawdzenie następuje przed pierwszym połączeniem. |
| SEC-AUDIT-APPEND-ONLY | security | HIGH | Rejestr audytowy (tabela audit_logs, budowana przez aplikację) jest niezmienialny. NIE zależy od PITR/pgAudit z INFRA-PITR — to dwa różne mechanizmy, pierwszy działa na planie darmowym Supabase, drugi wymaga planu Pro (patrz ADR-013). |
| SEC-403-LOGGING | security | HIGH | Odmowy dostępu są rejestrowane i alarmują przy serii prób. |
| SEC-PESEL-HASH | security | HIGH | PESEL przechowywany wyłącznie jako hash z solą. |
| SEC-RETENTION | security | MEDIUM | System ma zautomatyzowaną politykę retencji danych archiwalnych. |
| SEC-AI-CI-SECRETS | security | HIGH | CI wykrywa sekrety w zmianach kodu, a bramka weryfikacji działa wyłącznie na stałych wartościach testowych, bez dostępu do sekretów repozytorium. |
| INFRA-PITR | infra | MEDIUM | Baza produkcyjna ma odtwarzanie do punktu w czasie i rozszerzenie pgAudit. |
| INFRA-EU-REGION | infra | HIGH | Dane nie opuszczają Europejskiego Obszaru Gospodarczego, poza jawnie udokumentowanymi wyjątkami. |
| INFRA-GROQ-TRANSCRIPTION | infra | HIGH | Groq (USA, transfer na SCC z Customer DPA) jest jedynym zewnętrznym dostawcą AI: transkrypcja surowego audio (TRANSCRIBE) oraz etapy modelu językowego CLASSIFY, GENERATE, HANDOVER_STRUCTURE i TASK_PROPOSE. |
| SEC-AI-LLM-EGRESS | infra | HIGH | Wywołania zewnętrznych modeli AI wychodzą wyłącznie na dokładne adresy z AI_EGRESS dla danego etapu i jawnie zatwierdzonego trybu danych, z konfiguracją wyłącznie ze zmiennych AI_ENV; brak lub nieznany tryb oznacza odmowę. |

## Modułowość i flagi placówki (SC-SUP-06)

**Niewyłączalny Rdzeń:** `auth_sessions`, `rbac_mfa`, `organization_isolation`, `user_profile`, `mandatory_rodo_audit_logs`.

**Zasady polityki:** zapis `RPC_ONLY`, impersonacja `APP_COOKIE_AND_DB_SESSION`, trasy wieloflagowe `REQUIRE_ALL_MATCHING`, egzekwowanie RLS/RPC: tak.

| Klucz | Rodzaj | Domyślnie | Zależności | Nazwa |
|---|---|---|---|---|
| `module_facility_management` | `module` | włączony | — | Zarządzanie placówką |
| `module_residents_management` | `module` | włączony | — | Zarządzanie podopiecznymi |
| `module_voice_and_reports` | `module` | włączony | — | Nagrywanie i budowanie raportów |
| `module_shift_tasks` | `module` | włączony | — | Lista zadań i praca zmianowa |
| `module_audit_compliance` | `module` | wyłączony | — | Rozszerzone audytowanie aktywności |
| `module_family_portal` | `module` | włączony | `module_residents_management` | Portal rodziny i komunikacja |
| `module_documents_contracts` | `module` | włączony | `module_residents_management` | Umowy i dokumenty |
| `module_finance_budget` | `module` | wyłączony | `module_facility_management` | Budżetowanie i rentowność |
| `module_wearables_iot` | `module` | włączony | `module_residents_management` | Opaski i sensory IoT |
| `allow_org_admin_report_config` | `delegation` | wyłączony | `module_voice_and_reports` | Konfiguracja raportów przez Kierownika placówki |
| `allow_org_admin_contract_templates` | `delegation` | wyłączony | `module_documents_contracts` | Szablony umów przez Kierownika placówki |
