# 📖 Kanoniczna specyfikacja user stories — Silver Care

> **Wersja:** 2.32 (osobna aplikacja floty urządzeń `SC-OPS-01`, `SC-OPS-02` — 📝 PROPOZYCJA) · **Ostatnia aktualizacja:** 2026-12-10
> **Właściciele:** Darek Rink, Michał Sznurowski

## Jak czytać i utrzymywać ten dokument

**Po co ten plik.** To jest narracyjna, produktowa warstwa dokumentacji: *kto*, *w jakiej sytuacji*, *po co* i *jakie scenariusze brzegowe*. Kontrakt (`contracts/*.contract.mjs`) mówi, co system **musi** robić i jest egzekwowany bramką; ten dokument mówi, **dlaczego** i dla kogo.

**Hierarchia źródeł.** Przy sprzeczności **wygrywa kontrakt** i ADR-y z [`01-ADR-decisions.md`](01-ADR-decisions.md). Rozbieżności z kontraktem są tu jawnie oznaczone jako **⚖️ Rozstrzygnięcie** — nie poprawiaj treści historycznego story, tylko dopisz rozstrzygnięcie.

**Reguła utrzymania (obowiązuje ludzi i agentów — patrz `AGENTS.md`).**
1. Każda nowa funkcja, która nie jest pokryta istniejącym story, dostaje nowe story z kolejnym ID w swojej domenie (np. `SC-NUR-11`), **zanim** powstanie Work Order.
2. Każde story ma linię `🔗 Kontrakt` z identyfikatorami `@REQ` z `contracts/requirements.contract.mjs` albo jawne `brak REQ`.
3. Nowe wymaganie w kontrakcie wskazuje story w polu `source` (np. `source: 'SC-NUR-07'`).
4. Zmiana zakresu istniejącej funkcji = aktualizacja story w tym samym PR co kod.
5. Story dodane przez agenta ma status **📝 PROPOZYCJA** do czasu akceptacji drugiej osoby w code review.

**Legenda statusów** (stan na dzień aktualizacji, liczony wobec kontraktu i znaczników `@REQ` w testach — `node tools/sc-trace.mjs`):

| Symbol | Znaczenie |
|---|---|
| ✅ | Wszystkie powiązane `@REQ` mają testy |
| 🟡 | Częściowo — część kryteriów nie ma odpowiednika w kontrakcie |
| ⏸️ | Świadomie odłożone (`DEFERRED` w kontrakcie) |
| ❌ | Brak wymagania w kontrakcie |
| 📄 | Zadanie procesowe / prawne, poza kodem |
| 🔭 | Backlog, poza MVP |
| 📝 | PROPOZYCJA — story dopisane retroaktywnie, czeka na akceptację |

---

## ⚙️ DOMENA 0: INFRASTRUKTURA (Przygotowanie Go-Live)

### [TASK-INFRA-01] Eskalacja instancji Supabase do planu Pro (PITR & Audit Log)
🔗 **Kontrakt:** `INFRA-PITR` · **Status:** ⏸️ DEFERRED

**Cel operacji:** Migracja produkcyjnego klastra Supabase na tier komercyjny w celu odblokowania funkcji bezpieczeństwa klasy Enterprise.

**Kryteria akceptacji:**
- **AC1 (Ciągłość danych):** Aktywacja Point-in-Time Recovery (PITR). System musi zapewniać retencję logów i metryk zdrowotnych z możliwością odtworzenia stanu bazy co do sekundy.
- **AC2 (Pełna rozliczalność):** Wdrożenie rozszerzenia pgAudit. Każda operacja odczytu danych wrażliwych (dostęp do profilu podopiecznego) musi generować niezmienialny ślad w rejestrze zdarzeń.

> ⚖️ **Rozstrzygnięcie (ADR-013):** odłożone do decyzji o skalowaniu poza pilotaż. Rozliczalność w MVP zapewnia aplikacyjna tabela `audit_logs` (`SEC-AUDIT-APPEND-ONLY`), działająca na planie darmowym.

---

## 👑 DOMENA 0.5: SUPER ADMIN (Globalna kontrola)

### [SC-SUP-01] Globalne zarządzanie placówkami
🔗 **Kontrakt:** brak dedykowanego REQ (częściowo `ORG-PROVISION`, `ORG-ISOLATION`) · **Status:** 🟡 — dashboard zaimplementowany (`supabase/migrations/20260914180000_superadmin_dashboard_rpc.sql`, `tests/db/superadmin_dashboard.test.ts`), ale bez własnego `@REQ`

**User story:** Jako Super Admin Silver Care, chcę mieć dostęp do globalnego widoku wszystkich placówek oraz zarządzać ich cyklem życia, aby móc sprawnie skalować system dla nowych klientów.

**Kryteria akceptacji:**
- **AC1 (Widok globalny):** Panel „Super Admin Dashboard" prezentuje listę wszystkich `organizations` z podsumowaniem: liczba aktywnych seniorów, liczba personelu, data utworzenia.
- **AC2 (Tworzenie placówki):** Super Admin może zainicjować proces tworzenia nowego ośrodka, generując automatycznie strukturę bazy danych (tenant isolation).
- **AC3 (User management):** Możliwość dodawania/usuwania kont administratorów ośrodków (`org_admin`) przypisanych do konkretnej organizacji.

### [SC-SUP-02] Debugging i impersonacja (Log-as-User)
🔗 **Kontrakt:** `SUP-IMPERSONATION` · **Status:** ✅

**User story:** Jako Super Admin, chcę mieć możliwość „zalogowania się jako" wybrany Administrator Ośrodka, aby móc szybko diagnozować problemy techniczne i udzielać wsparcia bez konieczności udostępniania mi haseł przez klienta.

**Kryteria akceptacji:**
- **AC1 (Bezpieczeństwo impersonacji):** Akcja „Zaloguj jako" generuje tymczasowy, krótko żyjący token (TTL = 1h) z ograniczonymi uprawnieniami.
- **AC2 (Audit trail):** Każde użycie funkcji „Log-as-User" jest logowane w `audit_logs` z pełnym kontekstem: ID Super Admina, ID celu (kogo udajemy) oraz timestamp.
- **AC3 (Ograniczenia):** Super Admin w trybie impersonacji nie może usuwać konta, w którym się znajduje, ani zmieniać ustawień bezpieczeństwa platformy.

### [SC-SUP-03] Onboarding nowej placówki i Administratora Ośrodka
🔗 **Kontrakt:** `ORG-ISOLATION` (AC4), `ORG-PROVISION` (AC2–AC3) · **Status:** ✅

**User story:** Jako Super Admin Silver Care, chcę tworzyć profile nowych ośrodków opieki oraz przypisywać im pierwszych Administratorów (`org_admin`), aby sprawnie skalować platformę dla nowych klientów.

**Kryteria akceptacji:**
- **AC1 (RBAC):** System weryfikuje rolę użytkownika w `app_metadata` (rola `super_admin` ma wyłączne uprawnienia do tabeli `organizations`).
- **AC2 (Provisioning):** Administrator może utworzyć nowy rekord w `organizations` (nazwa, adres, limit podopiecznych).
- **AC3 (Auto-onboarding):** Przy tworzeniu placówki system automatycznie tworzy pierwszego `org_admin` (konto personelu z rolą `org_admin`) i wysyła mu bezpieczne zaproszenie na maila.
- **AC4 (Izolacja):** Każdy nowy ośrodek ma wygenerowany unikalny `organization_id`. Wszystkie polityki RLS w systemie (dla seniorów, personelu i rodzin) są automatycznie izolowane do tego ID.

### [SC-SUP-04] Panel zarządzania tożsamością i dostępem (IAM) — 📝 dopisane po v2.4
🔗 **Kontrakt:** `SUP-IAM-PANEL` · **Work Order:** [`SUP-IAM-PANEL.md`](workorders/SUP-IAM-PANEL.md) · **Status:** ✅ 📝

**User story:** Jako Super Admin (Power Admin), chcę mieć panel do zarządzania rolami i uprawnieniami użytkowników, aby kontrolować dostęp do systemu z jednego miejsca i mieć ślad każdej zmiany.

**Kryteria akceptacji:**
- **AC1:** Panel widoczny i dostępny wyłącznie dla konta o roli `super_admin`.
- **AC2:** Możliwość zarządzania przypisaniem ról do kont użytkowników.
- **AC3:** Widok audytu zmian uprawnień zintegrowany z `audit_logs`; wpis `role_change` bez danych osobowych.
- **AC4 (Zarządzanie statusem i usuwaniem kont):** Możliwość zablokowania konta (deaktywacja / unieważnienie sesji) lub trwałego usunięcia (dla kont testowych/błędnych) z poziomu panelu IAM z zabezpieczeniem przed modyfikacją własnego konta i rejestracją w audit_logs.
- **AC5 (Nazwy ról — 📝 2026-10-26):** Wszędzie w aplikacji rola ma polską nazwę biznesową z kontraktu (`ROLES.label`), bez identyfikatora technicznego w nawiasie: `super_admin` = „Administrator platformy”, `org_admin` = „Kierownik placówki”, `nurse` = „Personel opiekuńczy”, `legal_guardian` = „Opiekun prawny”, `family` = „Członek rodziny”. Reguła walidatora `R27-role-labels` pilnuje kształtu nazw.
- **AC6 (Tylko role z kontraktu — 📝 2026-10-26):** Dawne role (`admin`, `facility_manager`, `caregiver`, `paramedic`) nie dają dostępu ani w aplikacji, ani w politykach i funkcjach bazy; konto z taką rolą trafia na `/login?error=unauthorized`. Rola i placówka są zapisywane i czytane wyłącznie z `app_metadata`. Reguły bramki: `auth-legacy-role`, `auth-role-from-user-metadata`.

> ℹ️ Kontrakt od początku wskazywał `source: 'SC-SUP-04'`, ale story nie istniało w v2.4 — tu zostało uzupełnione.

### [SC-SUP-05] Globalne alerty systemowe i status platformy (System Status & Maintenance Alerts)
🔗 **Kontrakt:** brak REQ (wdraża reguły: `SEC-AUDIT-APPEND-ONLY`, `SEC-NO-PII-LOGS`, `UI-FOUR-STATES`, `MDR-VOCABULARY`) · **Work Order:** [`SUP-SYSTEM-STATUS.md`](workorders/SUP-SYSTEM-STATUS.md) · **Status:** 📝 PROPOZYCJA

> ℹ️ Ta funkcja nie wprowadza nowego identyfikatora `@REQ` w `contracts/requirements.contract.mjs` (brak nowego wpisu w kontrakcie — zmiana wymagałaby otwarcia okna kontraktowego przez człowieka). Story opiera się na istniejących regułach audytu i normach interfejsu.

**User story:** Jako Super Admin (operator platformy Silver Care), chcę zarządzać statusem technicznym platformy oraz publikować globalne komunikaty serwisowe (o trwających pracach naprawczych lub niedostępności konkretnych usług), a na pulpicie placówki (`org_admin`) usunąć statyczną atrapę „Status systemu: Stabilny” na rzecz użytecznej metryki operacyjnej ośrodka i globalnego bannera ostrzegawczego (Wariant A), aby placówki otrzymywały rzetelną informację o utrudnieniach bezpośrednio od operatora systemu.

**Kryteria akceptacji:**
- **AC1 (Wyłączność zarządzania dla Super Admina):** Widok `/admin/system-status` oraz akcje publikowania i zamykania alertów systemowych są dostępne wyłącznie dla roli `super_admin` (brak dostępu dla `org_admin`, `nurse`, `legal_guardian`, `family`; blokada modyfikacji w trybie impersonacji).
- **AC2 (Publikacja i zamykanie alertów serwisowych):** Super Admin może utworzyć komunikat serwisowy określający poziom ważności (`info`, `warning`, `error`), stan systemu (`operational`, `degraded`, `maintenance`), listę dotkniętych modułów (`voice_pipeline`, `wearables`, `notifications`, `platform`), tytuł oraz opis problemu dla placówek, a także jednym kliknięciem zakończyć alert (przywracając status stabilny).
- **AC3 (Globalny banner dla placówek — Wariant A):** Gdy w systemie istnieje aktywny alert od Super Admina, w panelach placówki (`/admin` oraz `/staff`) na górze ekranu wyświetla się czytelny `SystemAlertBanner` informujący personel i kierownictwo placówki o trwających pracach i niedostępnych usługach. Gdy system działa bez zakłóceń (brak aktywnych alertów), banner nie jest renderowany.
- **AC4 (Wycofanie atrapy z pulpitu placówki — Wariant A):** Z głównego pulpitu administratora placówki (`/admin`) zostaje usunięty statyczny kafelek KPI „Status systemu: Stabilny”, a w jego miejsce prezentowany jest rzeczywisty wskaźnik operacyjny ośrodka („Raporty do zatwierdzenia” — liczba raportów w statusie `draft`).
- **AC5 (Ślad audytowy i 4 stany UI):** Każda publikacja i zakończenie alertu systemowego rejestruje wpis w `audit_logs` (`SYSTEM_ALERT_PUBLISHED` / `SYSTEM_ALERT_RESOLVED`) bez danych osobowych (`SEC-NO-PII-LOGS`). Panel Super Admina obsługuje 4 stany UI (`loading`, `empty`, `success`, `error`).
- **AC6 (Termin wygaśnięcia — 📝 2026-10-26):** Przy publikacji Super Admin może podać opcjonalny termin wygaśnięcia (`system_alerts.expires_at`, późniejszy niż utworzenie). Po terminie alert znika z banera placówek i z listy aktywnych, a w historii ma status „Wygasł”; wiersz w bazie nie jest zmieniany. Bez terminu alert trwa do ręcznego zakończenia. Termin z przeszłości jest odrzucany przed zapisem.

### [SC-SUP-06] Modułowość platformy sterowana flagami (Feature Flags) w panelu Super Admina per placówka
🔗 **Kontrakt:** `SUP-FEATURE-FLAGS`, `VOICE-DOCK-REPORTS`, `ORG-ISOLATION`, `SUP-IMPERSONATION`, `SEC-AUDIT-APPEND-ONLY`, `SEC-NO-PII-LOGS`, `SEC-403-LOGGING`, `UI-FOUR-STATES`, `UI-TERMINOLOGY` · **Work Order:** [`WO-SUP-FEATURE-FLAGS.md`](workorders/WO-SUP-FEATURE-FLAGS.md) · **Status:** 📝 PROPOZYCJA

> ℹ️ Wymaganie `SUP-FEATURE-FLAGS`, katalog w `contracts/features.contract.mjs`, zasób `organization_feature_flags` w `contracts/roles.contract.mjs` oraz reguła bramki `R35-feature-flags` zostały dopisane i rozszerzone po review w Etapie 1.

**User story:** Jako Administrator platformy (`super_admin`), chcę włączać i wyłączać duże moduły systemowe (9 domen biznesowych) oraz flagi delegacji uprawnień (2 delegacje) indywidualnie dla każdej placówki (`organization_id`) z poziomu panelu Super Admina (`/admin/organizations/[id]`), aby kontrolować zakres udostępnianych funkcji na etapie pilotażu i planów subskrypcyjnych oraz bezpiecznie delegować wybrane uprawnienia konfiguracyjne Kierownikowi placówki (`org_admin`) z pełnym egzekwowaniem w UI, API, Server Actions i RLS.

**Kryteria akceptacji:**
- **AC1 (Kontrakt źródłem prawdy i niewyłączalny Rdzeń):** Katalog 9 dużych modułów systemowych (`module_facility_management`, `module_residents_management`, `module_voice_and_reports`, `module_shift_tasks`, `module_audit_compliance`, `module_family_portal`, `module_documents_contracts`, `module_finance_budget`, `module_wearables_iot`), 2 flag delegacji (`allow_org_admin_report_config`, `allow_org_admin_contract_templates`), wartości domyślne oraz graf zależności (`dependsOn`) istnieją wyłącznie w `contracts/features.contract.mjs`. Niewyłączalny Rdzeń (`Core`: uwierzytelnianie, RBAC/MFA, `organizations`, profil oraz obowiązkowy rejestr audytowy RODO `audit_logs`) pozostaje zawsze aktywny.
- **AC2 (Jedna ścieżka zapisu, blokada impersonacji i ról):** Flagi przechowuje odizolowana tabela `organization_feature_flags` (nie `organizations.settings`). Bezpośredni `INSERT`/`UPDATE`/`DELETE` z sesji aplikacyjnych jest zablokowany na poziomie PostgreSQL — jedyną ścieżką zapisu jest atomowe RPC `set_organization_feature_flag`. Próba modyfikacji flagi przez `org_admin`, `nurse`, `legal_guardian`, `family` albo podczas faktycznej impersonacji (`sc_impersonation` + aktywna sesja impersonacji DB + claim JWT `impersonator_id`) jest odrzucana zarówno przez Server Action, jak i przez RPC w PostgreSQL.
- **AC3 (Egzekwowanie pełnostosowe, w tym RLS/RPC, bez regresji):** Wyłączenie modułu dla placówki A ukrywa jego nawigację i widoki po stronie serwera (przy wyłączonym `module_family_portal` layout `(family)` renderuje `ListEmpty` bez pętli przekierowań i bez wycieku danych), zwraca `403 FEATURE_DISABLED_FOR_ORG` na powiązanych trasach API (z regułą `REQUIRE_ALL_MATCHING` dla tras wieloflagowych, np. `/api/residents/[id]/report/latest`) i Server Actions oraz blokuje dostęp w politykach RLS i domenowych RPC (m.in. `daily_reports` i `get_family_resident_overview`), nie wpływając na placówkę B (`ORG-ISOLATION`) ani na Rdzeń (`Core`).
- **AC4 (Zależności i atomowa kaskada):** Włączenie modułu potomnego lub flagi delegującej bez aktywnego modułu nadrzędnego jest blokowane w UI i po stronie bazy (`FEATURE_DEPENDENCY_DISABLED`). Wyłączenie modułu nadrzędnego wymaga potwierdzenia (`ConfirmDialog`) i dezaktywuje wszystkie zależne moduły oraz flagi delegacji w jednej transakcji PostgreSQL.
- **AC5 (Audyt i E2E):** Każda zmiana flagi (w tym kaskadowa) odkłada niemutowalny wpis `ORG_FEATURE_FLAG_UPDATED` w `audit_logs` w tej samej transakcji bez PII (`SEC-NO-PII-LOGS`). Przełączenie flagi przez `super_admin` i natychmiastowy efekt w sesji `org_admin` są potwierdzone testami DB (`tests/db/feature_flags.test.ts`) i Playwright E2E (`e2e/feature-flags.spec.ts`).

### [SC-SUP-07] Globalny przełącznik transkrypcji STT (UpCloud / Groq), auto-fallback i zatrzymanie przy błędzie redakcji w panelu Super Admina
🔗 **Kontrakt:** `SUP-GLOBAL-AI-CONFIG`, `INFRA-EU-REGION`, `INFRA-GROQ-TRANSCRIPTION`, `VOICE-MEDICAL-STRIP`, `VOICE-RESIDENT-ASSIGN`, `SUP-IMPERSONATION`, `SEC-MFA-STAFF`, `SEC-AUDIT-APPEND-ONLY`, `SEC-NO-PII-LOGS`, `UI-FOUR-STATES`, `UI-TERMINOLOGY` · **Status:** 📝 PROPOZYCJA

> ℹ️ Zakres zawężony po review do przełącznika transkrypcji STT (`UpCloud` / `Groq`), osobnego przełącznika „Automatyczny fallback do Groq” oraz twardego zatrzymania zadania przed modelem LLM przy nieudanej redakcji (`fail-closed`). Funkcja wprowadza wymaganie `SUP-GLOBAL-AI-CONFIG`, wpis prywatnego dostawcy EOG (`PRIVATE_EOG_VPS` dla etapów `TRANSCRIBE` i `REDACT`) oraz politykę `PLATFORM_AI_CONFIG` w `contracts/integration.contract.mjs`, zasób `platform_ai_config` (`RPC_ONLY`) i zdarzenie audytowe `PLATFORM_AI_CONFIG_UPDATED` w `contracts/roles.contract.mjs`.

**User story:** Jako Administrator platformy (`super_admin`), chcę w widoku `/admin/global-config` przełączać aktywnego dostawcę transkrypcji STT pomiędzy prywatnym serwerem `UpCloud` w EOG a `Groq` (Whisper), sterować osobnym przełącznikiem „Automatyczny fallback do Groq” na wypadek niedostępności serwera `UpCloud` oraz badać stan zmiennych środowiskowych i endpointu `/health` bez ujawniania sekretów, przy jednoczesnym zachowaniu rzeczywistych czasów segmentów w kolejce oraz bezwzględnym zatrzymaniu przetwarzania przed modelem LLM w razie błędu redakcji.

**Kryteria akceptacji:**
- **AC1 (Kontrakt źródłem prawdy i prywatny dostawca EOG VPS):** Dostawca `PRIVATE_EOG_VPS` (`region: 'EU_POLAND'`, `auth: 'BEARER_TOKEN'`, etapy `TRANSCRIBE`, `REDACT`) oraz polityka `PLATFORM_AI_CONFIG` (`sttProviders: ['private_vps', 'groq']`, `sttFallbackProvider: 'groq'`, `redactFailClosed: true`) żyją w `contracts/integration.contract.mjs`. Zasób `platform_ai_config` (`read: ['super_admin']`, bezpośredni zapis zablokowany `RPC_ONLY`) oraz zdarzenie `PLATFORM_AI_CONFIG_UPDATED` w `AUDIT_REQUIREMENTS.mustLog` są zadeklarowane w `contracts/roles.contract.mjs`.
- **AC2 (Tabela singleton bez sekretów, RLS i atomowy zapis `RPC_ONLY`):** Wybór dostawcy STT (`stt_provider` = `'private_vps' | 'groq'`) i flagę zapasową (`auto_fallback_enabled`) przechowuje tabela singleton `platform_ai_config` (`id = true`), odizolowana od `organizations.settings` i niezawierająca żadnych tokenów ani kluczy API. Bezpośredni `INSERT`/`UPDATE`/`DELETE` z sesji aplikacyjnych jest zablokowany — jedyną ścieżką zapisu jest atomowe RPC `set_platform_ai_config` (`SECURITY DEFINER`), wymuszające rolę `super_admin`, drugi składnik MFA (`staff_mfa_satisfied`) i brak aktywnej impersonacji (`sc_impersonation`, `active_impersonation_sessions`, `impersonator_id`).
- **AC3 (Jednolity routing STT, ręczny wybór Groq i rzeczywiste czasy segmentów):** Zarówno starszy endpoint `/api/voice/transcribe`, jak i workery Next.js (`voice-capture-worker`, `voice-assignment-worker`, `/api/cron/process-voice-captures`) respektują tę samą konfigurację `platform_ai_config`. Przy wyborze `UpCloud` i wyłączonym fallbacku brak URL-a, tokenu lub awaria VPS generuje zero żądań do Groq. Po ręcznym wyborze `Groq` worker transkrypcji uruchamia się również bez konfiguracji STT na `UpCloud`, wywołuje Groq z `response_format = 'verbose_json'`, waliduje obecność wymaganych czasów segmentów i zapisuje rzeczywiste czasy `start_ms` / `end_ms` z odpowiedzi dostawcy (odrzucając odpowiedź bez czasów jako błąd).
- **AC4 (Ograniczony auto-fallback STT i bezwzględny `fail-closed` na etapie `REDACT`):** Przełączenie z `UpCloud` do `Groq` przy włączonym „Automatyczny fallback do Groq” następuje wyłącznie po błędzie sieci, przekroczeniu czasu lub odpowiedzi HTTP 5xx (błąd konfiguracji, HTTP 4xx oraz niepoprawna struktura odpowiedzi kończą próbę u wybranego dostawcy bez wywołania Groq). Redakcja sprawdza własną konfigurację na swoim etapie i nigdy nie ma obejścia — po nieudanej redakcji zadanie zatrzymuje się, a model LLM otrzymuje zero żądań.
- **AC5 (Panel `/admin/global-config` i diagnostyka bez wycieku sekretów):** Widok `/admin/global-config` i link w `AdminSidebar` są dostępne wyłącznie dla `super_admin` (brak dostępu dla `org_admin`, `nurse`, `legal_guardian`, `family`; blokada formularza przy impersonacji). Formularz udostępnia wybór `UpCloud` / `Groq` dla STT oraz osobny przełącznik „Automatyczny fallback do Groq”, prezentuje obecność zmiennych środowiskowych wyłącznie jako wartość logiczną i bada `<origin>/health` po stronie serwera.
- **AC6 (Ślad audytowy i weryfikacja pełnostosowa):** Każda zmiana w `set_platform_ai_config` zapisuje w tej samej transakcji niemutowalny wpis `PLATFORM_AI_CONFIG_UPDATED` w `audit_logs` bez PII i bez sekretów. Działanie potwierdzają testy logiki (`tests/logic/platform_ai_config.test.ts`), bazy (`tests/db/platform_ai_config.test.ts`) i Playwright E2E (`e2e/super-admin-global-config.spec.ts`).

---

## 🛰️ DOMENA 0.6: FLOTA URZĄDZEŃ (Operator floty)

> ℹ️ **Decyzja Michała z 2026-12-08:** monitoring stacji, routerów i urządzeń działa w **osobnej aplikacji** z własną rolą. Nie trafia do panelu super admina ani do `apps/web`. Powody:
> - flota ma obsłużyć także inne branże (np. hotele), więc nie może zależeć od pojęć opieki;
> - operator floty nie potrzebuje uprawnień super admina, takich jak impersonacja czy konfiguracja AI;
> - zdalne działania na sprzęcie wymagają osobnej, wąskiej roli.
>
> Nazwy aplikacji, roli i subdomeny są robocze do okna kontraktowego. Decyzja D15 w [VOICE_DEVICES_STATION_REQUIREMENTS.md](architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md), issue #456.

### [SC-OPS-01] Panel floty: stan stacji, routerów i urządzeń każdego klienta oraz oś zdarzeń urządzenia
🔗 **Kontrakt:** brak REQ (propozycja: `DEVICE-FLEET-MONITORING`, `DEVICE-FLEET-ROUTER-HEARTBEAT`); powiązane `VOICE-DEVICE-REGISTRY`, `VOICE-DEVICE-CHECKIN`, `VOICE-DEVICE-RETURN-ALERT`, `VOICE-DEVICE-FIRMWARE-UPDATE`, `ORG-ISOLATION`, `SEC-MFA-STAFF`, `SEC-AUDIT-APPEND-ONLY`, `SEC-NO-PII-LOGS` · **ADR:** ADR-022 · **Status:** 📝 PROPOZYCJA

**User story:** Jako operator floty Silver Care chcę widzieć w jednym panelu stan każdej stacji, routera i urządzenia u każdego klienta oraz historię zdarzeń każdego urządzenia. Dzięki temu wykryję awarię, zanim zgłosi ją placówka, a na pytania klienta odpowiem faktami.

**Kryteria akceptacji:**
- **AC1 (Osobna aplikacja i rola):** Panel jest osobną aplikacją w monorepo (roboczo `apps/fleet`) na własnej subdomenie, z własnym logowaniem i obowiązkowym MFA. Dostęp ma tylko nowa rola globalna (roboczo `fleet_operator`, „Operator floty”), która nie wynika z `super_admin`. Operator floty nie ma dostępu do danych opieki: podopiecznych, notatek, raportów, transkryptów ani nagrań. Aplikacja nie importuje kodu z `apps/web`. Wspólne są tylko `@silvercare/contracts` i pakiety wydzielone z `apps/web`.
- **AC2 (Model danych bez pojęć opieki):** Dane floty opisują klienta, lokalizację, stację, router i urządzenie. Nie zawierają podopiecznych, personelu ani pojęć opieki, aby ta sama aplikacja obsłużyła inną branżę. Klientem jest dziś `organizations`, powiązane przez identyfikator na wzór `external_org_links`. Placówka może mieć kilka stacji (STA-07).
- **AC3 (Lista klientów):** Widok startowy to tabela klientów z kolumnami:
  - liczba stacji;
  - routery w sieci i poza siecią;
  - urządzenia aktywne, w stacji, w rezerwie i unieważnione;
  - wersje firmware'u;
  - ostatni problem.

  Widokiem domyślnym jest tabela (`ui-default-view-table`).
- **AC4 (Router):** Router stacji co 5 minut wysyła na serwer Silver Care zgłoszenie techniczne. W RUT241 robi to funkcja „Data to Server” przez HTTPS, z własnym tokenem routera. Zgłoszenie zawiera:
  - aktywne łącze (LAN albo LTE) i przełączenia między łączami;
  - siłę sygnału LTE;
  - czas pracy;
  - zużycie danych karty SIM;
  - wersję RutOS.

  Router bez zgłoszenia od 15 minut ma status „poza siecią”. Zgłoszenie nie zawiera listy urządzeń z sieci placówki ani adresów spoza sieci stacji.
- **AC5 (Wskazanie przyczyny):** Panel wskazuje możliwą przyczynę, gdy milkną wszystkie urządzenia stacji:
  - router zgłasza się dalej: problem z urządzeniami albo z siecią Wi-Fi stacji;
  - router też milczy: awaria zasilania albo łącza stacji.

  To wskazanie, a nie diagnoza: panel pokazuje zgłoszenia, na których je opiera.
- **AC6 (Oś zdarzeń urządzenia):** Każde urządzenie ma oś zdarzeń z wybranego okresu:
  - wyjęcie ze stacji (`CHECKOUT`) i odłożenie (pierwszy `CHECKIN` po przerwie), czas w stacji i poza nią;
  - wynik sprawdzenia po zmianie: urządzenie wróciło albo nie wróciło do stacji (`SC-ADM-27`);
  - zgrane notatki: liczba, czas trwania każdej i łącznie, rozmiar oraz wynik (`ACCEPTED`, `DUPLICATE`, `HASH_MISMATCH`);
  - odrzucone żądania (`DEVICE_REVOKED`, `FORBIDDEN_FIELD`, `RETRY_LATER`);
  - firmware: wersja i wynik aktualizacji (`update_result`, np. `UPDATE_ROLLED_BACK`);
  - bateria, liczba niewysłanych notatek i stan zegara z każdego zgłoszenia.
- **AC7 (Rejestr zdarzeń od pierwszego dnia):** Trasy urządzeń zapisują zdarzenia do rejestru, do którego można tylko dopisywać. Zapis działa od pierwszego dnia pilotażu, nawet jeśli panel powstanie później, bo historii sprzed jego uruchomienia nie da się odtworzyć. Rejestr zawiera wyłącznie pola techniczne z `fields` protokołu urządzeń. Nie ma w nim treści notatki, transkryptu, `resident_id` ani autora.
- **AC8 (Statystyki):** Dla urządzenia i klienta w wybranym okresie panel pokazuje:
  - liczbę wyjęć ze stacji i średni czas poza stacją;
  - odsetek zwrotów po zmianie;
  - liczbę i średnią długość notatek;
  - liczbę problemów z firmware'em;
  - najniższy stan baterii przy odłożeniu.

  Statystyki dotyczą sprzętu i nigdy nie są liczone na osobę.
- **AC9 (Sprzęt, nie ludzie):** Panel nie pokazuje, kto miał urządzenie: ani wpisów wydania (`voice_device_assignments`), ani autora ustalonego z przedstawienia. Dane floty nie trafiają do zestawień o pracownikach (ALERT-11, art. 22³ KP). Kierownik placówki zachowuje własny widok w `apps/web` (#326, `SC-ADM-26`, `SC-ADM-27`).
- **AC10 (Audyt na żądanie):** Operator floty eksportuje zestawienie dla klienta albo urządzenia za wybrany okres. Zestawienie obejmuje:
  - oś zdarzeń;
  - działania zdalne (`SC-OPS-02`);
  - wpisy `audit_logs` dotyczące urządzeń: rejestrację, unieważnienie, wysyłki alertów i wydania firmware'u.

  Eksport nie zawiera numerów telefonów ani danych osobowych, a sam eksport trafia do `audit_logs`. Służy np. IOD klienta albo wyjaśnieniu incydentu.
- **AC11 (Diagnostyka):** Widok urządzenia pokazuje:
  - ostatnie zgłoszenia z polami technicznymi;
  - kody błędów tras urządzeń po stronie serwera;
  - dryf zegara względem `server_time`;
  - pliki diagnostyczne z `SC-OPS-02`.
- **AC12 (Dostęp do danych klienta):** Każde otwarcie szczegółów klienta albo urządzenia zostawia ślad dostępu: kto, kiedy i do którego klienta. Pracę operatora floty obejmuje umowa powierzenia z placówką jako serwis sprzętu.
- **AC13 (Retencja):** Surowe zdarzenia są przechowywane przez okres ustalony w oknie kontraktowym (propozycja: 90 dni). Potem zostają dzienne zestawienia na urządzenie.

> ❓ **Pytania otwarte (do okna kontraktowego):**
> - nazwy aplikacji, roli i subdomeny;
> - wspólny projekt Supabase z osobnym schematem czy osobny projekt (rekomendacja: wspólny, bo zdarzenia zapisują trasy urządzeń w `apps/web`);
> - okres retencji zdarzeń;
> - czy Kierownik placówki widzi oś zdarzeń swoich urządzeń. W połączeniu z grafikiem pozwala ona ustalić osobę (art. 22³ KP).

### [SC-OPS-02] Zdalne działania naprawcze na urządzeniach i routerach
🔗 **Kontrakt:** brak REQ (propozycja: `DEVICE-FLEET-REMOTE-ACTIONS`, protokół urządzeń 1.4.0); powiązane `VOICE-DEVICE-FIRMWARE-UPDATE`, `VOICE-DEVICE-SECURITY`, `SEC-MFA-STAFF`, `SEC-AUDIT-APPEND-ONLY`, `INFRA-EU-REGION` · **ADR:** ADR-022 · **Status:** 📝 PROPOZYCJA

**User story:** Jako operator floty Silver Care chcę zdalnie wykonać na urządzeniu albo routerze bezpieczne działanie serwisowe, aby usunąć typową awarię bez wizyty w placówce.

**Kryteria akceptacji:**
- **AC1 (Kanał):** Urządzenie nie przyjmuje połączeń przychodzących. Polecenie dociera do niego w odpowiedzi na `CHECKIN`, więc tylko wtedy, gdy urządzenie leży w stacji. Wymaga to protokołu 1.4.0: pola `command` w odpowiedzi `CHECKIN` i pola `command_result` w kolejnym zgłoszeniu.
- **AC2 (Dozwolone polecenia):** Lista jest zamknięta w kontrakcie:
  - przesłanie pliku diagnostycznego: dziennik techniczny i zrzut po awarii, bez buforów audio i bez pamięci PSRAM;
  - restart urządzenia;
  - ponowienie wysyłki niewysłanych notatek;
  - czasowa zmiana poziomu dziennika, która sama wygasa;
  - instalacja wskazanego wydania firmware'u albo powrót do poprzedniego, przez mechanizm z `VOICE-DEVICE-FIRMWARE-UPDATE`.
- **AC3 (Polecenia wykluczone):** Zdalnie nie wolno zmienić tokenu ani sieci Wi-Fi, przywrócić ustawień fabrycznych ani usunąć nagrań. Błąd takiego polecenia odcina urządzenie od serwera albo kasuje dane. Kontrakt celowo nie pozwala urządzeniu usuwać nagrań po `DEVICE_REVOKED`. Te działania wykonuje się serwisowo przez USB.
- **AC4 (Router):** Zdalny restart routera i modemu LTE jest możliwy tylko przez RMS Teltoniki. RMS to nowy podmiot przetwarzający (Litwa, EOG), więc wymaga wpisu w rejestrze podmiotów przetwarzających i w `PROVIDERS`. Do tej decyzji router jest tylko monitorowany (`SC-OPS-01/AC4`).
- **AC5 (Wykonanie):** Każde polecenie wymaga podania powodu, świeżego MFA i potwierdzenia. Polecenie ma stany: oczekuje, dostarczone, wykonane albo błąd. Wygasa, gdy urządzenie nie zgłosi się w ciągu 24 godzin. Unieważnione urządzenie nie dostaje poleceń.
- **AC6 (Audyt i przejrzystość):** Każde polecenie i jego wynik trafiają do `audit_logs` z identyfikatorem operatora i powodem. Kierownik placówki widzi w swoim panelu, że na urządzeniu placówki wykonano działanie serwisowe.
- **AC7 (Pliki diagnostyczne):** Pliki diagnostyczne trafiają do prywatnego bucketu z krótką retencją (propozycja: 30 dni). Firmware nie zapisuje w dzienniku treści notatek ani danych osobowych, co sprawdza test w repozytorium urządzeń.

---

## 👑 DOMENA 1: ADMINISTRATOR (Zarządzanie ośrodkiem)

### [SC-ADM-02] Dodawanie podopiecznego i przypisywanie rodziny
🔗 **Kontrakt:** `ADM-RESIDENT-ADD`, `SEC-PESEL-HASH` · **Status:** ✅

**User story:** Jako Administrator, chcę dodać profil podopiecznego i przypisać do niego członka rodziny (określając ich relację), aby rodzina mogła korzystać z platformy.

**Scenariusze:**
- **Przypadek 1 (Happy path):** Admin wpisuje dane podopiecznego (z PESEL-em), dodaje maila córki, ustawia relację „Córka" (`daughter`). System tworzy rekord `resident`, wysyła zaproszenie i dodaje rekord do `resident_relative_links`.
- **Przypadek 2 (Podopieczny już istnieje):** Admin próbuje dodać seniora o tym samym PESEL.

**Kryteria akceptacji:**
- **AC1 (Bezpieczeństwo):** Numer PESEL musi zostać zapisany wyłącznie jako hash (SHA-256 + salt) w kolumnie `pesel_hash`. Brak plaintextu w bazie.
- **AC2 (Izolacja):** Dodany senior musi mieć przypisany `organization_id` zgodny z tokenem JWT admina.
- **AC3 (Relacje):** Tabela `resident_relative_links` musi zapisać kod relacji (np. `relationship: 'daughter'`, `is_primary_contact: true`).

> ⚖️ **Rozstrzygnięcie (ADR-012):** przyjęcie może od razu obejmować przypisanie łóżka; pensjonariusz bez łóżka jest stanem poprawnym. Patrz też `SC-ADM-11`.

### [SC-ADM-03] Zarządzanie powiązaniami rodziny z seniorem (dodawanie i edycja dostępów)
🔗 **Kontrakt:** `ADM-RESIDENT-ADD`, `MDR-VOCABULARY` (AC1), `ORG-ISOLATION` (AC2), `ADM-INVITE` (AC4) · **Status:** ✅

**User story:** Jako Administrator, chcę dodawać kolejnych członków rodziny do profilu podopiecznego, zmieniać ich relacje oraz edytować lub cofać ich uprawnienia, aby zapewnić właściwym osobom dostęp do raportów, a nieuprawnionym natychmiast go odcinać.

**Scenariusze:**
- **Przypadek 1 (Dodanie kolejnego członka rodziny — happy path):** Admin otwiera kartę seniora, podaje e-mail syna, wybiera kod relacji (`son`) oraz zaznacza, czy jest to kontakt główny (`is_primary_contact`). System dodaje wpis do `resident_relative_links` i wysyła zaproszenie.
- **Przypadek 2 (Konto rodziny już istnieje):** System nie tworzy nowego konta auth, lecz dopisuje kolejny rekord `resident_id <-> family_user_id` w tabeli `resident_relative_links`.
- **Przypadek 3 (Edycja relacji):** Admin zmienia relację z `daughter` na `legal_guardian`. System aktualizuje rekord w `resident_relative_links`.
- **Przypadek 4 (Cofnięcie dostępu):** Admin zmienia status na `revoked`. Silnik RLS natychmiast odcina dostęp do widoku `family_daily_reports`.

**Kryteria akceptacji:**
- **AC1 (Nomenklatura & MDR):** Używamy wyłącznie pojęć podopieczny / senior / pensjonariusz. Słowo zakazane z `FORBIDDEN_UI_TERMS` nie występuje w interfejsie i opisie funkcji ze względu na wymogi MDR.
- **AC2 (Natychmiastowa izolacja RLS):** Dostęp członka rodziny do danych seniora wynika wyłącznie z obecności aktywnego rekordu w tabeli `resident_relative_links`. Dodanie, modyfikacja lub usunięcie rekordu natychmiastowo zmienia wynik zapytań SQL wykonywanych przez konto rodziny (Postgres Row Level Security).
- **AC3 (Walidacja kontaktu głównego):** Tabela `resident_relative_links` pilnuje, aby dany senior miał tylko jeden aktywny kontakt główny (`is_primary_contact = true`). Ustawienie tej flagi dla nowej osoby automatycznie zdejmuje ją z poprzedniej.
- **AC4 (Brak wycieku PII przy zaproszeniach):** Jeśli rodzina nie ma jeszcze konta, zaproszenie e-mail zawiera bezpieczny token rejestracyjny. Token nie ujawnia w treści wiadomości danych osobowych ani PESEL-u podopiecznego przed zaktywowaniem konta.

> ⚖️ **Rozstrzygnięcie (ADR-003):** `legal_guardian` to **osobna rola** o innych uprawnieniach (jedyna po stronie bliskich, która może wyrazić zgodę), a nie kolejna wartość pola `relationship`. Przypadek 3 oznacza więc zmianę roli dostępowej, nie samego kodu pokrewieństwa.

### [SC-ADM-05] Archiwizacja podopiecznego (miękkie usunięcie RODO)
🔗 **Kontrakt:** `ADM-ARCHIVE`, `SEC-RETENTION` (AC4), `INT-INGEST-PRECONDITIONS` (AC3) · **Status:** ✅

**User story:** Jako Administrator, chcę zarchiwizować profil podopiecznego, aby odciąć dostęp rodzinie bez niszczenia logów audytowych, oraz mieć możliwość pełnego usunięcia danych (RODO).

**Kryteria akceptacji:**
- **AC1 (Miękka archiwizacja):** Ustawienie `archived_at = NOW()`. RLS całkowicie ukrywa seniora przed rodziną. Personel otrzymuje dostęp wyłącznie SELECT (blokada INSERT/UPDATE).
- **AC2 (Twarde usunięcie — art. 17 RODO):** Operacja DELETE kaskadowo kasuje logi, głosy i metryki. W rejestrze `audit_logs` dane osobowe są redagowane do `[REDACTED DUE TO GDPR]`.
- **AC3 (Blokada wejścia danych):** Zarówno archiwizacja, jak i usunięcie powodują, że webhooki z chmury Polar natychmiast odrzucają nowe paczki danych dla danego `resident_id`.
- **AC4 (Polityka retencji — RODO):** System posiada zautomatyzowaną politykę retencji danych archiwalnych (np. 5 lat od daty `archived_at`). Po upływie tego czasu system wykonuje kaskadowe, nieodwracalne usunięcie danych (twardy DELETE), zapisując w logu audytowym jedynie wpis: „Usunięcie danych zgodnie z polityką retencji [ID podopiecznego]".

### [SC-ADM-07] Logowanie dwuetapowe (MFA / 2FA) dla personelu
🔗 **Kontrakt:** `SEC-MFA-STAFF` · **Status:** ✅

**User story:** Jako Administrator lub Pielęgniarka, chcę logować się do systemu z użyciem drugiego składnika uwierzytelniania (aplikacji Authenticator), aby moje konto i dane podopiecznych były bezpieczne nawet w przypadku wycieku hasła.

**Kryteria akceptacji:**
- **AC1 (Wymuszenie AAL2):** Mechanizm logowania na frontendzie (Next.js) weryfikuje poziom sesji. Jeśli użytkownik ma rolę `nurse` lub `org_admin`, system wymusza podanie 6-cyfrowego kodu TOTP przed dopuszczeniem do jakichkolwiek widoków z danymi podopiecznych.
- **AC2 (Ekran onboardingu / parowania):** Przy pierwszym logowaniu do systemu pracownik widzi ekran z kodem QR do zeskanowania w aplikacji typu Google Authenticator / Authy.
- **AC3 (Weryfikacja sesji):** Jeśli pracownik zaloguje się tylko hasłem, backend bazy danych (Supabase RLS) i tak zablokuje mu dostęp do tabel, dopóki nie przejdzie poprawnie weryfikacji MFA. Wyjątkiem są konta rodzin (`family`), które pozostają przy zwykłym logowaniu.
- **AC4 (Testy):** Operator może czasowo wyłączyć wymóg MFA w odizolowanym środowisku z danymi syntetycznymi. Test nadal korzysta z rzeczywistej tożsamości i dotychczasowych uprawnień użytkownika. Produkcja zawsze wymaga sesji `aal2`.

### [SC-ADM-08] Wysyłanie bezpiecznych zaproszeń dla rodziny
🔗 **Kontrakt:** `ADM-INVITE` · **Status:** ✅

**User story:** Jako Administrator, chcę wysłać zaproszenie e-mail do członka rodziny, aby mógł on samodzielnie i bezpiecznie założyć konto powiązane z profilem jego bliskiego (podopiecznego).

**Kryteria akceptacji:**
- **AC1 (Brak wycieków PII):** Treść wiadomości e-mail z zaproszeniem zawiera jedynie bezpieczny, wygasający link (np. na 7 dni) oraz anonimowe powitanie. Nie może zawierać imienia, nazwiska ani PESEL-u podopiecznego.
- **AC2 (Tworzenie relacji):** Kliknięcie w link przez członka rodziny przenosi go na ekran ustawiania hasła. Po poprawnej rejestracji system automatycznie przypisuje nowo utworzone konto do odpowiedniego `resident_id` z ustaloną wcześniej przez administratora relacją (np. córka) z tabeli `family_invitations`.
- **AC3 (Unieważnianie):** Administrator ma w swoim panelu podgląd wysłanych zaproszeń ze statusem `pending` i może je w każdej chwili ręcznie unieważnić (`revoke`), zanim rodzina zdąży założyć konto.
- **AC4 (Zachowanie roli w OAuth):** Rola z zaproszenia (`legal_guardian` lub `family`) jest zachowywana także przy realizacji zaproszenia przez Google OAuth (`/auth/callback`), nie tylko przy rejestracji hasłem.

### [SC-ADM-09] Zarządzanie siecią placówek (Multi-Org View)
🔗 **Kontrakt:** brak REQ · **Status:** ⏸️ ZAPARKOWANE (poza MVP — zarządzanie siecią placówek w MVP realizuje rola `super_admin`; powiązanie `org_admin` z wieloma placówkami odłożone do etapu po pilotażu)

**User story:** Jako Administrator przypisany do sieci placówek, chcę widzieć wszystkie ośrodki w mojej sieci, aby szybko przełączać się między nimi i zarządzać personelem centralnie.

**Kryteria akceptacji:**
- **AC1 (Network scope):** Jeśli konto posiada przypisanie do wielu `organization_id`, system włącza „Network View" (przełącznik placówek w headerze).
- **AC2 (Kontekstualność):** Zmiana placówki w dropdownie odświeża RLS całego interfejsu (widzimy tylko seniorów i notatki z wybranej placówki).
- **AC3 (Raportowanie sieciowe):** Dashboard główny pokazuje agregat danych dla całej sieci (np. „Łącznie podopiecznych w sieci: 450").

> ⚖️ **Rozstrzygnięcie:** Zaparkowane poza zakresem MVP decyzją product ownera. Obecny model ról (`roles.contract.mjs`) zakłada jeden `organization_id` w tokenie dla `org_admin`, a zarządzanie siecią ośrodków i impersonację placówek zapewnia rola `super_admin` (`/admin/organizations`). Rozszerzenie relacji `org_admin` do wielu placówek powróci przy skalowaniu platformy na grupy kapitałowe.

---

## 🩺 DOMENA 2: PERSONEL (Pielęgniarki / Opiekunowie)

### [SC-NUR-01] Widok tablicy oddziału (Big Picture)
🔗 **Kontrakt:** `NUR-BOARD`, `ORG-ISOLATION` · **Status:** ✅

**User story:** Jako Personel, chcę widzieć listę pensjonariuszy w mojej placówce wraz ze statusem ich notatek dziennych (np. „Gotowy", „Draft otwarty", „Brak wpisu").

**Kryteria akceptacji:**
- **AC1 (Uprawnienia multi-tenant):** Personel widzi wyłącznie seniorów ze swojej placówki (wymuszane przez RLS na `organization_id`).

### [SC-NUR-02] Asystent głosowy (Dyktafon AI)
🔗 **Kontrakt:** `VOICE-DRAFT-ISOLATION` (AC1), `VOICE-ZERO-GUESSING` (AC2), `VOICE-RETENTION` (AC3), `VOICE-FOLLOWUP` (P2), `VOICE-MEDICAL-STRIP` (P1, P3) · **Status:** ✅

**User story:** Jako Pielęgniarka, chcę podyktować raport o seniorze do brudnopisu (`daily_logs`). Asystent AI rozdziela treść na brudnopis personelu i wersję bezpieczną dla rodziny. Asystent AI ma poinformować personel, jeśli jakiś podopieczny nie został zaraportowany lub brakuje danych.

**Scenariusze:**
- **Przypadek 1 (Pełny kontekst):** „Pan Jan zjadł cały obiad, spał dobrze, czuje się świetnie. Rano podano mu furosemid."
  *Then:* „Furosemid" ląduje w `daily_logs` (brudnopis). Reszta w `daily_reports_draft`.
- **Przypadek 2 (Brak kontekstu — follow-up):** „Pani Anna dzisiaj okej."
  *Then:* AI odsyła polecenie `follow_up`. Interfejs odtwarza/wyświetla pytanie: „A jak u Pani Anny z apetytem?". Pielęgniarka dogrywa odpowiedź.
- **Przypadek 3 (Naruszenie godności):** „Pan Tomasz zwymiotował na łóżko i miał biegunkę."
  *Then:* AI parsuje to do `daily_reports_draft` jako opis dyskomfortu, a oryginał trafia do `daily_logs`.

**Kryteria akceptacji:**
- **AC1 (Izolacja brudnopisów):** Tabela `daily_logs` jest niedostępna dla rodziny. Zredagowane podsumowanie trafia do draftu raportu dla rodziny (`daily_reports`).
- **AC2 (Nagranie o podopiecznym):** Aplikacja przekazuje UUID podopiecznego wybranego przed nagraniem. Ten tryb wymaga `resident_id` i zachowuje przypisanie z aplikacji. Jednoznaczne fragmenty z karty trafiają do prywatnego potoku. Fragment ze sprzeczną wzmianką czeka w kolejce „Fragmenty do sprawdzenia”, gdzie kierownik placówki albo kierownik właściwej zmiany potwierdza wybrane przypisanie lub wyłącza fragment z przetwarzania. Ponowienie wysyłki zachowuje pierwotne źródło i nie powiela efektów przetwarzania. Tryb nagrania ogólnego opisuje `SC-NUR-19`. Model otrzymuje anonimową treść, a system łączy wynik z właściwym podopiecznym przed zapisem.
- **AC3 (Retencja):** Surowe zapisy w tabelach `voice_draft_notes` mają ustawiony TTL (czas życia) na 30 dni, po czym są automatycznie usuwane przez bazodanowego Crona.
- **AC4 (Retencja konfigurowalna i pliki audio — 📝 2026-11-17):** Nagrania z aplikacji i z urządzeń są zapisywane w prywatnym buckecie `voice-recordings` (UE). Retencję ustawia kierownik placówki albo super admin dla danej placówki, w zakresie 7–90 dni, domyślnie 30 dni. Cron usuwa po terminie i plik, i wiersz `voice_draft_notes`; zatwierdzone raporty zostają. Zmiana retencji trafia do `audit_logs`. Decyzja Michała z 2026-11-17; kontrakt: `VOICE_RETENTION`, zasób `voice_retention_settings`.

> ⚖️ **Rozstrzygnięcie (ADR-006, ADR-007):** trzy strumienie `MEDICAL` / `DISCOMFORT` / `BEHAVIORAL` rozdzielane **przed** wejściem do modelu generującego; dane medyczne nigdy nie trafiają do promptu raportu dla bliskich.

### [SC-NUR-03] Zatwierdzanie raportów (wieczorny triage)
🔗 **Kontrakt:** `REPORT-APPROVAL` · **Status:** ✅

**User story:** Jako Pielęgniarka lub Administrator placówki, chcę zatwierdzić Peace Letter w tabeli `daily_reports`, aby udostępnić go rodzinie.

**Kryteria akceptacji:**
- **AC1:** W momencie generowania draftów system zapisuje metadane modelu AI (`ai_model`, `ai_prompt_version`), aby zapewnić „AI Provenance" dla celów audytowych.
- **AC2:** Kliknięcie „Zatwierdź" ustawia `status = 'published'` oraz zapisuje `approved_by`. Dopiero wtedy RLS udostępnia raport w widoku `family_daily_reports`.
- **AC3 (EU AI Act):** Raport dla rodziny musi posiadać etykietę: „Podsumowanie generowane przy wsparciu AI, zatwierdzone przez personel placówki".
- **AC4 (Wspólny szkic dobowy):** Notatki o podopiecznym oraz zatwierdzone fakty z nagrań ogólnych i z urządzeń zasilają jeden szkic w `daily_reports` na podopiecznego i dobę w strefie `Europe/Warsaw`. Uprawniony personel tej placówki dopisuje własne źródła przez RPC. Autorstwo każdego źródła jest zachowane. Ręczna korekta zabezpiecza szkic przed automatycznym nadpisaniem, a po publikacji zapis głosowy nie tworzy drugiego raportu za tę samą dobę.

### [SC-NUR-04] Obsługa braku sieci w dyktafonie PWA (offline-first)
🔗 **Kontrakt:** `VOICE-OFFLINE` · **Status:** ✅

**User story:** Jako Pielęgniarka, chcę móc nagrywać notatki głosowe nawet w miejscach bez zasięgu internetu, mając pewność, że nagranie wysyła się automatycznie po odzyskaniu połączenia.

**Kryteria akceptacji:**
- **AC1 (Offline indicator):** Po utracie łączności sieciowej interfejs dyktafonu wyświetla dyskretną ikonę/baner „Tryb Offline".
- **AC2 (Kolejkowanie):** Nagrana notatka głosowa zostaje tymczasowo zapisana w lokalnej pamięci przeglądarki (IndexedDB). UI pokazuje licznik „Oczekujące nagrania (1)".
- **AC3 (Auto-sync):** Po powrocie połączenia sieciowego PWA automatycznie przesyła skolejkowane audio do Edge Function `voice-assistant` i informuje pielęgniarkę komunikatem Toast: „Notatki zostały pomyślnie przesłane".

### [SC-NUR-05] Zarządzanie harmonogramem dnia i aktywnościami placówki
🔗 **Kontrakt:** `NUR-AGENDA` · **Status:** ✅

**User story:** Jako Personel, chcę szybko dodawać i edytować pozycje w planie dnia (np. menu posiłków, zajęcia grupowe, wizyty terapeutyczne), aby rodzina mogła być na bieżąco z tym, co dzieje się w placówce.

**Kryteria akceptacji:**
- **AC1 (Struktura danych):** System umożliwia tworzenie wpisów w tabeli `agenda_items`. Każdy wpis posiada: `type` (np. „posiłek", „aktywność", „wizyta"), `title`, `description`, `start_time` oraz `is_communal` (flaga oznaczająca, czy dotyczy wszystkich, czy konkretnego seniora).
- **AC2 (Efektywność):** Personel może tworzyć „Szablony dnia" (np. standardowy jadłospis), aby nie wpisywać ręcznie powtarzalnych aktywności każdego dnia.
- **AC3 (Izolacja):** Każdy wpis w `agenda_items` jest automatycznie przypisywany do `organization_id`. Personel widzi i edytuje tylko harmonogramy własnej placówki (wymuszane przez RLS).
- **AC4 (Status):** Po zapisaniu harmonogram jest natychmiast dostępny do odczytu dla rodzin w ich portalu.

### [SC-NUR-06] Globalny pulpit pielęgniarski
🔗 **Kontrakt:** `NUR-BOARD` · **Status:** ✅

**User story:** Jako Pielęgniarka, chcę widzieć zbiorczy pulpit wszystkich moich podopiecznych, aby jednym rzutem oka wiedzieć, kto wymaga uwagi (np. brak notatki, zgłoszenia głosowe).

**Kryteria akceptacji:**
- **AC1 (Widok listy):** Tabela z listą wszystkich seniorów, gdzie każdy wiersz to status: [Zdjęcie | Imię | Status notatki (Gotowy/Draft/Brak) | Ostatnie zgłoszenie].
- **AC2 (Filtrowanie):** Możliwość filtrowania po sektorach/piętrach placówki.
- **AC3 (Szybka akcja):** Kliknięcie w status (np. „Brak wpisu") otwiera modal do szybkiego dodania notatki dla tego konkretnego seniora.

---

## 👨‍👩‍👧 DOMENA 3: RODZINA (Family Portal)

### [SC-FAM-01] Rejestracja rodziny z zaproszenia (onboarding flow)
🔗 **Kontrakt:** `FAM-ONBOARDING` · **Status:** ✅

**User story:** Jako zaproszony członek rodziny, chcę otworzyć link z e-maila, ustawić swoje hasło i zaakceptować regulamin, aby uzyskać dostęp do profilu mojego bliskiego.

**Kryteria akceptacji:**
- **AC1 (Walidacja tokena):** Wejście na stronę `/aktywacja?token=XYZ` weryfikuje token w tabeli `family_invitations`. Jeśli token wygasł (>7 dni) lub został anulowany, UI pokazuje czytelny komunikat błędu z prośbą o kontakt z placówką.
- **AC2 (Tworzenie konta):** Formularz wymaga podania bezpiecznego hasła oraz zaznaczenia zgód RODO. Po zatwierdzeniu system aktywuje konto, dopisuje wiersz do `resident_relative_links` z przypisaną relacją i automatycznie loguje użytkownika do Portalu Rodziny.

> ⚖️ **Rozstrzygnięcie (ADR-003):** zgody na przetwarzanie danych o zdrowiu wyraża wyłącznie pensjonariusz albo opiekun prawny — rola `family` akceptuje regulamin i zgody dotyczące własnego konta, nie zgody art. 9 za pensjonariusza.

### [SC-FAM-03] Sprawdzanie dashboardu w ciągu dnia (kluczowy scenariusz pętli)
🔗 **Kontrakt:** `FAM-DASHBOARD` (AC1), `MDR-NO-METRIC-ALARM` (AC2), `INT-SYNC-STALENESS` (AC3), `MDR-NO-PHYSIO-TO-FAMILY` · **Status:** ✅

**User story:** Jako zatroskany syn/córka, loguję się na portal, aby sprawdzić „Peace Letter" (Raport Dnia) mojego bliskiego i upewnić się, że wszystko jest w porządku.

**Scenariusze:**
- **Przypadek 1 (Godzina 09:00 — poranek):**
  *Given:* Nowy dzienny raport (Peace Letter) nie został jeszcze napisany.
  *When:* Rodzina otwiera aplikację.
  *Then:* Wyświetla się DUŻY kafelek: „Wczorajszy Raport (13 Sierpnia): Pan Jan czuł się świetnie...". Sekcja komfortu wyświetla stan oczekiwania na integrację.
- **Przypadek 2 (Godzina 14:00 — popołudnie):**
  *Given:* Opaska Polar synchronizuje się w placówce co 2 godziny.
  *When:* Rodzina wchodzi na dashboard.
  *Then:* Raport tekstowy wciąż jest z wczoraj. Użytkownik widzi status oczekiwania na publikację dzisiejszego Peace Letter.
- **Przypadek 3 (Godzina 20:15 — po wieczornym triage'u):**
  *Given:* Pielęgniarka zaakceptowała `daily_log`.
  *When:* Rodzina dostaje SMS. Wchodzi na aplikację.
  *Then:* Ekran główny płynnie zmienia stan. Pokazuje się „Raport na dziś (14 Sierpnia): Pan Jan był na spacerze...".

**Kryteria akceptacji:**
- **AC1:** Frontend odpytuje widok `family_daily_reports` o najnowszy rekord ze statusem `published`.
- **AC2 (Guardrails):** Aplikacja pod żadnym pozorem nie może renderować powiadomień typu „Push / Alarm" przy spadku liczby kroków. Aplikacja z zasady jest „cicha" dla IoT, a powiadomienia wysyła wyłącznie dla nowego Peace Letter.
- **AC3 (Brak łączności):** Jeśli w tabeli `polar_connections` pole `last_successful_sync_at` wskazuje czas starszy niż 6 godzin, UI delikatnie informuje: „Urządzenie obecnie poza zasięgiem huba".
- **AC4 (Empty state komfortu):** Karta Dzienny Komfort (wykresy z opaski) wyświetla się w stanie Empty State z szarym tłem i komunikatem: „Funkcja inteligentnych wskaźników komfortu jest w przygotowaniu", aby zostawić miejsce na przyszłe integracje.
- **AC5 (Tylko fakty — 📝 2026-10-26):** Podsumowanie dnia pokazuje długość snu i kroki z metryk albo „Brak danych”. Bez ocen samopoczucia, apetytu czy snu zgadywanych z treści raportu i bez emoji (`MDR-NO-INTERPRETATION`); ikony w portalu rodziny pochodzą z biblioteki interfejsu.

> ⚖️ **Rozstrzygnięcie:**
> - **ADR-001:** ingest Polara **jest w MVP**, więc AC4 (pusty stan „w przygotowaniu") dotyczy tylko pensjonariusza bez połączonego urządzenia lub bez zgody.
> - **ADR-005 (wariant B):** karta komfortu pokazuje wyłącznie metryki behawioralne (kroki, czas aktywności, długość i godziny snu) — nigdy tętna, HRV ani wyniku snu.
> - **ADR-002:** tabela `polar_connections` z AC3 nie istnieje — stan synchronizacji żyje w warstwie integracyjnej (`external_wearable_links`), próg w `SYNC_STALENESS` w kontrakcie integracji.

### [SC-FAM-04] Zostawienie wiadomości (asynchroniczny hydrant)
🔗 **Kontrakt:** `FAM-MESSAGES` · **Status:** ✅

**User story:** Jako Rodzina, chcę wysłać krótką wiadomość („Przywiozę mu jutro nowe okulary"), by nie dzwonić na dyżurkę.

**Kryteria akceptacji:**
- **AC1 (Dane asynchroniczne):** Wiadomość trafia do tabeli `family_messages`. Są one niemutowalne i chronione przez RLS (wymagany status `active` w powiązaniu rodziny).
- **AC2 (Rate limiting):** Reguła Cloudflare WAF ogranicza wysyłkę do 3 wiadomości na godzinę per rodzina.

> ⚖️ **Rozstrzygnięcie:** kontrakt wymaga limitu 3/h na konto i czytelnego komunikatu po przekroczeniu — nie narzuca Cloudflare WAF jako mechanizmu. Odczyt i odpowiedź po stronie placówki przysługują wyłącznie roli `org_admin` (Kierownik / Administrator Placówki) w widoku `/admin/messages` (`SC-NUR-07`); rola `nurse` (Personel opiekuńczy / Wsparcie) nie ma dostępu do wiadomości od rodzin.

### [SC-FAM-05] Przełączanie kontekstu podopiecznego
🔗 **Kontrakt:** `FAM-MULTI-RESIDENT` · **Status:** ✅

**User story:** Jako członek rodziny opiekujący się więcej niż jednym seniorem w placówce, chcę łatwo przełączać widok między moimi bliskimi.

**Kryteria akceptacji:**
- **AC1:** Jeśli konto rodziny jest powiązane w `resident_relative_links` z więcej niż jednym aktywnym `resident_id`, w nagłówku aplikacji wyświetla się rozwijane menu (Select) z listą imion seniorów.
- **AC2:** Zmiana wybranego seniora natychmiast odświeża stan dashboardu, ładując dedykowany widok `family_daily_reports` oraz `family_wearable_comfort` dla wybranego `resident_id`.

### [SC-FAM-06] Przeglądanie planu dnia i aktywności bliskiego
🔗 **Kontrakt:** `FAM-AGENDA`, `FAM-AGENDA-NO-MEDICAL` · **Status:** ✅

**User story:** Jako Rodzina, chcę widzieć plan dnia mojego bliskiego (menu, aktywności, zaplanowane wizyty), aby czuć większą bliskość z jego codziennym życiem i wiedzieć, czy uczestniczył w zajęciach.

**Kryteria akceptacji:**
- **AC1 (Dostępność):** Na dashboardzie (w widoku `SC-FAM-03`) pojawia się sekcja „Plan Dnia", która wyświetla dane z tabeli `agenda_items` dla danego seniora na aktualną datę.
- **AC2 (Widok zagregowany):** Rodzina widzi w jednym widoku zarówno aktywności indywidualne (np. „Rehabilitacja o 11:00"), jak i wspólne dla placówki (np. „Obiad", „Wspólne czytanie").
- **AC3 (RLS protection):** Dostęp jest chroniony przez RLS: rodzina może wykonać SELECT na `agenda_items` wyłącznie dla `resident_id` przypisanych do ich profilu w `resident_relative_links`.
- **AC4 (Empty state):** Jeśli plan dnia nie został uzupełniony przez personel, sekcja wyświetla komunikat: „Plan dnia na dziś jest w przygotowaniu przez zespół opiekunów".
- **AC (Bez treści medycznych — 📝 2026-10-26, `FAM-AGENDA-NO-MEDICAL`):** Pozycje typu `medication` i pozycje, których tytuł zawiera słowo z `AGENDA_FAMILY_EXCLUSION` (kontrakt prezentacji, po kilka słów dla każdej kategorii `MEDICAL`), nie są zwracane bliskim przez bazę (`agenda_items.family_visible` + RLS). Pozycje niemedyczne o podobnym brzmieniu („Wizyta wnuczki”, „Lekcja tańca”) zostają. Personel widzi przy dodawaniu i edycji wpisu, że pozycja nie będzie widoczna dla rodziny. Widok rodziny nie ma kategorii leków.

### [SC-FAM-07] Dedykowany widok portalu rodziny po zgonie lub wypisie podopiecznego (archiwum pamiątkowe i 30-dniowe okno retencji)
🔗 **Kontrakt:** `FAM-DASHBOARD`, `ADM-ARCHIVE`, `SEC-RETENTION` · **WO:** `FAM-RESIDENT-OFFBOARDING` · **Status:** 📝 PROPOZYCJA

**User story:** Jako Osoba bliska (`family` / `legal_guardian`) zmarłego lub wypisanego podopiecznego, chcę po zalogowaniu zobaczyć taktowny, wyciszony ekran informacyjny z możliwością pobrania pamiątkowego archiwum raportów i wpisów podopiecznego, aby zachować wspomnienia z pobytu bliskiego w placówce, mając jasną informację o 30-dniowym terminie wygaszenia dostępu do portalu.

**Kryteria akceptacji:**
- **AC1 (Wyciszony widok informacyjny):** Po zarejestrowaniu zgonu (`death_date`) lub zakończenia pobytu (`contract_end_date`) podopiecznego, portal rodziny (`/dashboard`) prezentuje dedykowany, wyciszony ekran informacyjny zamiast codziennego pulpitu, agendy i czatu.
- **AC2 (Pamiątkowe archiwum pobytu):** Bliski ma dostęp do przycisku „Pobierz pamiątkowe archiwum pobytu”, generującego zestawienie opublikowanych raportów behawioralnych i wspomnień z okresu pobytu (z zachowaniem granic MDR i zakazu słowa „pacjent”).
- **AC3 (30-dniowe okno retencji):** Rodzina zachowuje ograniczony dostęp w trybie odczytu przez 30 dni od daty zgonu lub wypisu, z jawną informacją o dacie wygaszenia dostępu i liczbie pozostałych dni.
- **AC4 (Odcięcie po okresie retencji):** Po upływie 30 dni od daty zgonu/wypisu albo po jawnym ustawieniu `archived_at` dostęp do danych pobytu zostaje automatycznie odcięty zgodnie z polityką `SOFT_ARCHIVE_THEN_RETENTION`.

### [SC-FAM-08] Minimalny zakres danych podopiecznego dla bliskich
🔗 **Kontrakt:** `FAM-RESIDENT-DATA-MINIMIZATION` · **Status:** 📝 PROPOZYCJA

> ℹ️ Decyzja Michała z 2026-11-16: przegląd przy `SC-ADM-24` wykazał, że polityka `residents_family_select` daje bliskim cały wiersz `residents` powiązanego podopiecznego. Przez API bliski odczyta skrót PESEL, orzeczenie o niepełnosprawności (`is_zsn`), poziom opieki, uwagi przyjęciowe personelu, stawkę i ścieżkę pliku umowy — choć portal rodziny żadnej z tych danych nie pokazuje.

**User story:** Jako placówka chcę, aby bliscy mieli dostęp wyłącznie do danych podopiecznego potrzebnych w portalu rodziny, aby dane szczególnej kategorii (art. 9 RODO) i dane umowy nie były dostępne poza personelem, nawet przez bezpośrednie zapytanie do API.

**Kryteria akceptacji:**
- **AC1 (Brak odczytu tabeli):** Role `family` i `legal_guardian` nie mają polityki `SELECT` na `residents`. Zapytanie bliskiego do tabeli zwraca zero wierszy (test na poziomie bazy).
- **AC2 (Jawna lista kolumn):** Jedyną ścieżką odczytu jest `get_family_resident_overview()`: identyfikator, imię, nazwisko, zdjęcie, data zgonu, data końca umowy, data archiwizacji.
- **AC3 (Plan dnia placówki):** Pozycje planu dnia bez podopiecznego (`resident_id IS NULL`) nadal są widoczne dla bliskich z aktywnym powiązaniem w placówce (`SC-FAM-06`), bez odczytu `residents` w kontekście bliskiego.
- **AC4 (Portal bez zmian dla użytkownika):** Nagłówek z wyborem podopiecznego, pulpit, plan dnia, wiadomości i zgody działają jak dotąd; błąd RPC to jawny komunikat, nie ciche przejście na odczyt tabeli.
- **AC5 (Kolejność wdrożenia):** Kod portalu przestaje czytać `residents` przed migracją, która zdejmuje politykę (wspólna baza `staging` i produkcji).

---

## ⚖️ DOMENA 4: COMPLIANCE (Zapewnienie zgodności)

### [TASK-LEGAL-01] Formalizacja „fosy regulacyjnej" (RODO & podprocesorzy)
🔗 **Kontrakt:** pośrednio `INFRA-EU-REGION` (umowy powierzenia z dostawcami) · **Status:** 📄 — warunek pilotażu w [`00-PREREQUISITES.md`](00-PREREQUISITES.md)

**Cel operacji:** Sfinalizowanie umów z dostawcami zewnętrznymi w celu zabezpieczenia przetwarzania danych wrażliwych i budowy przewagi regulacyjnej.

**Kryteria akceptacji:**
- **AC1 (DPA z podprocesorem):** Zawarcie wiążącej umowy Data Processing Agreement z Polar Electro Oy. Podmiot ten zostaje oficjalnie zarejestrowany jako podprocesor danych telemetrycznych (model B2B).
- **AC2 (Transparentność & non-MD):** Aktualizacja polityki prywatności o zapisy o pseudonimizacji danych (ID sprzętowe) oraz ich rezydencji na terenie EOG. Jasne wskazanie celu: wyłącznie wsparcie dobrostanu (kategoria non-medical device).

### [SC-COMP-01] Mechanizm „feedback loop" (korekta błędów AI)
🔗 **Kontrakt:** `REPORT-AI-FEEDBACK` · **Status:** ✅

**User story:** Jako Pielęgniarka, chcę móc zgłosić błąd w wygenerowanym przez AI raporcie, aby zapewnić bezpieczeństwo danych i umożliwić analizę jakości modelu.

**Kryteria akceptacji:**
- **AC1 (Zgłaszanie):** W widoku edycji raportu (przed zatwierdzeniem) dostępny jest przycisk „Zgłoś błąd" (zamiast „Zatwierdź").
- **AC2 (Klasyfikacja):** System wymusza wybór kategorii błędu (np. Błąd medyczny, Halucynacja, Naruszenie prywatności), aby móc precyzyjnie kategoryzować incydenty w logach audytowych.
- **AC3 (AI provenance):** Zgłoszenie zapisuje snapshot wygenerowanego tekstu wraz z ID wersji modelu (`ai_prompt_version`) w tabeli `ai_feedback_log`, co tworzy ścieżkę audytową dla celów compliance.

---

## 🛡️ WYMAGANIA NIEFUNKCJONALNE (NFR) I BEZPIECZEŃSTWO

### [NFR-SEC-01] Reżim czystości logów (No PII Logging)
🔗 **Kontrakt:** `SEC-NO-PII-LOGS`, `NTF-NO-PII` · **Status:** ✅

**User story:** Jako Administrator Systemu, wymagam absolutnej blokady wycieku danych wrażliwych do warstwy infrastrukturalnej, aby zachować najwyższe standardy prywatności i zgodność z RODO.

**Kryteria akceptacji:**
- **AC1 (Izolacja logów):** Komponenty backendowe (Next.js, Edge Functions) mają zakaz przesyłania danych osobowych oraz telemetrycznych do konsoli i zewnętrznych systemów monitoringu (Vercel, Sentry, Datadog).
- **AC2 (Obsługa błędów):** Procedury try/catch mogą operować wyłącznie na anonimowych `resident_id` (UUID) i błędach technicznych. Wykrycie logowania obiektu z danymi pensjonariusza na produkcji traktowane jest jako krytyczny incydent.

### [NFR-SEC-02] Obligatoryjne uwierzytelnianie wieloskładnikowe (MFA)
🔗 **Kontrakt:** `SEC-MFA-STAFF` · **Status:** ✅

**User story:** Jako Administrator, chcę wymusić logowanie dwuetapowe dla personelu, aby zabezpieczyć dostęp do profili podopiecznych przed nieautoryzowanym przejęciem konta.

**Kryteria akceptacji:**
- **AC1 (Wymuszenie 2FA):** Konfiguracja Supabase Auth musi aktywnie blokować dostęp bez drugiego składnika (Authenticator/SMS) dla ról `org_admin` oraz `nurse`.

### [NFR-UI-01] Design system i UI
🔗 **Kontrakt:** `UI-FOUR-STATES` (AC1), `UI-ACCESSIBILITY` (AC3), `design.contract.mjs` (AC2) · **Status:** ✅

**User story:** Jako użytkownik, chcę korzystać z interfejsu opartego na nowoczesnym, ciepłym design systemie, aby praca z systemem była intuicyjna i kojąca.

**Kryteria akceptacji:**
- **AC1 (Storybook):** Każdy komponent (inputy, dashboard, listy) musi być dostępny w Storybooku w 4 stanach (Loading, Empty, Success, Error).
- **AC2 (Język wizualny):** Paleta kolorystyczna „Ciepłe Zaufanie" (beże, kojąca zieleń, wyraźna typografia sans-serif).
- **AC3 (Accessibility):** UI zgodne z WCAG 2.1 (odpowiedni kontrast, możliwość powiększania tekstu).

**Stany komponentów Next.js:**
- **Loading** — szkielety stron (Skeletons / UI Pulse).
- **Empty** — grafika i komunikat dla nowego seniora.
- **Error / Denied** — komunikaty braku zgód / HTTP 429.
- **Toast / Notifications** — pływające powiadomienia kontekstowe w rogu ekranu.

> ⚖️ **Rozstrzygnięcie (ADR-011):** tokeny (17 px tekst bazowy, kontrast min. 4.5:1, cel dotykowy 48 px) pochodzą z `design.contract.mjs`; kolor nie służy do oceny stanu zdrowia seniora.

> ⚖️ **Rozstrzygnięcie (ADR-014, 2026-10-05):** liczby z ADR-011 zostały zmienione na skalę szablonu shadcn-admin: tekst bazowy 14 px, cel dotykowy 32 px (kontrast 4.5:1 i zasada „kolor nie ocenia" bez zmian). Aktualne wartości są w `design.contract.mjs`; szczegóły w `NFR-UI-03`.

### [NFR-SEC-04] Security incident response (SIEM lite)
🔗 **Kontrakt:** `SEC-403-LOGGING` · **Status:** ✅

**User story:** Jako Super Admin, chcę być informowany o podejrzanych próbach dostępu do bazy danych, aby móc reagować na potencjalne incydenty bezpieczeństwa.

**Kryteria akceptacji:**
- **AC1 (Audit log):** Wszystkie zdarzenia HTTP 403 Forbidden (odmowa dostępu RLS) są logowane do tabeli `security_audit` z pełnym kontekstem: ID użytkownika, timestamp, ścieżka API i adres IP.
- **AC2 (Alertowanie):** W przypadku przekroczenia progu 10 nieudanych prób dostępu z jednego IP w ciągu 1 minuty system wysyła alert do kanału monitoringu, wymagając potwierdzenia „akcji naprawczej" przez admina.

### [NFR-SEC-05] Zarządzanie sesjami użytkownika
🔗 **Kontrakt:** `SEC-SESSION` · **Status:** ✅

**User story:** Jako użytkownik systemu, chcę mieć kontrolę nad moimi aktywnymi sesjami, aby móc bezpiecznie zarządzać dostępem do danych.

**Kryteria akceptacji:**
- **AC1 (Globalny sign-out):** W ustawieniach profilu użytkownik widzi listę aktywnych urządzeń i posiada przycisk „Wyloguj ze wszystkich urządzeń", który unieważnia wszystkie aktywne tokeny sesyjne w Supabase Auth.
- **AC2 (Bezpieczeństwo sesji):** Sesje nieaktywne powyżej 30 minut są automatycznie unieważniane (tylko dla ról personelu i adminów).

### [NFR-SEC-07] Skanowanie sekretów w CI i bramka bez sekretów
🔗 **Kontrakt:** `SEC-AI-CI-SECRETS` · **Status:** 📝 PROPOZYCJA

**User story:** Jako właściciel produktu (Michał, Darek), chcę, żeby CI zatrzymywało zmianę zawierającą klucz lub token, a bramka weryfikacji nie miała dostępu do sekretów repozytorium, aby przypadkowo wklejony sekret nie trafił do publicznego repozytorium i aby kod z pull requesta nie mógł odczytać poświadczeń baz.

**Kryteria akceptacji:**
- **AC1 (Skan zmian):** Każdy pull request i push przechodzi skan gitleaks wszystkich nowych commitów. Wykrycie sekretu kończy CI błędem, a raport nie wypisuje wartości sekretu.
- **AC2 (Fałszywy klucz):** Pull request z wstawionym fałszywym kluczem nie przechodzi CI.
- **AC3 (Jawne wyjątki):** Wyjątki skanera żyją w `.gitleaks.toml` i obejmują wyłącznie zastępcze wartości testowe.
- **AC4 (Bramka bez sekretów):** Job `verify` w `.github/workflows/ci.yml` dostaje wyłącznie stałe wartości testowe i nie odwołuje się do `secrets.*`.
- **AC5 (Historia):** Jednorazowy skan całej historii Gita jest wykonany, a wynik (bez wartości sekretów) opisany w #378.

### [NFR-SEC-08] Groq jedynym dostawcą AI, dokładna lista endpointów i jawny tryb danych
🔗 **Kontrakt:** `SEC-AI-LLM-EGRESS`, `INFRA-EU-REGION`, `INFRA-GROQ-TRANSCRIPTION` · **ADR:** ADR-024 · **Status:** 📝 PROPOZYCJA

**User story:** Jako właściciel produktu (Michał, Darek), chcę, żeby transkrypty i notatki trafiały wyłącznie do zatwierdzonych adresów jednego dostawcy AI z umową powierzenia, a system bez jawnie ustawionego trybu danych w ogóle nie wywoływał modeli zewnętrznych, aby pomyłka w konfiguracji nie wysłała danych podopiecznych do nieznanego dostawcy.

**Kryteria akceptacji:**
- **AC1 (Dokładna lista):** Dozwolone adresy (schemat, host, ścieżka) z etapami i trybami danych żyją w `AI_EGRESS` w `integration.contract.mjs`. Host `x.eu` ani `eu-x.attacker.com` nie przechodzi tylko dzięki nazwie. Adres Mistrala jest odrzucany.
- **AC2 (Etap):** Adres z listy użyty na etapie, którego wpis nie obejmuje, jest odrzucany przed wysłaniem żądania.
- **AC3 (Tryb danych):** `VOICE_DATA_MODE` = `real` albo `synthetic`. Brak wartości lub wartość nieznana oznacza odmowę bez żadnego żądania sieciowego.
- **AC4 (Mock):** Lokalny mock działa wyłącznie w trybie `synthetic`.
- **AC5 (Konfiguracja):** Aplikacja nie wczytuje `.env.local` z dysku w czasie działania i czyta wyłącznie 6 zmiennych AI z `AI_ENV`. Wycofane nazwy (`EU_LLM_*`, `MISTRAL_API_KEY`, `ALLOW_DEMO_GROQ_FALLBACK`, `REPORT_LLM_MODEL` i inne) blokuje bramka.
- **AC6 (Groq):** Groq obsługuje transkrypcję i wszystkie etapy modelu językowego, wyłącznie modelami produkcyjnymi z kontraktu i bez cichego modelu zastępczego (decyzja Michała i Darka z 2026-12-07).
- **AC7 (Zapis modelu):** `ai_model` w raporcie to model faktycznie użyty w żądaniu (`groq/<model>`), a nie wartość z osobnej zmiennej.

---

## 🆕 DOPISANE PO v2.4 (retroaktywnie, na podstawie zrealizowanych Work Orderów)

> 📝 Wszystkie poniższe story mają status **PROPOZYCJA**. Powstały z Work Orderów i commitów, które weszły do `main` bez odpowiednika w v2.4. Treść opisuje zakres faktycznie zrealizowany; ID nadano jako kolejne w domenie. Wymagają akceptacji w code review.
>
> ⚠️ **Kolizja identyfikatorów:** Work Ordery `ADM-BULK-IMPORT` i `ADM-DATA-EXPORT` powołują się na wewnętrzne ID `ADM-07` i `ADM-08`, które kolidują z `SC-ADM-07` (MFA) i `SC-ADM-08` (zaproszenia). Tutaj dostają nowe ID `SC-ADM-13` i `SC-ADM-14`.

### Domena 1 — Administrator

#### [SC-ADM-10] Rejestr pokoi i łóżek placówki
🔗 **Kontrakt:** `ADM-FACILITY-MANAGE`, `ADM-BED-ASSIGNMENT`, `ADM-FACILITY-OCCUPANCY` (źródło: ADR-012) · **WO:** [`ADM-FACILITY-MANAGE`](workorders/ADM-FACILITY-MANAGE.md), [`ADM-BED-ASSIGNMENT`](workorders/ADM-BED-ASSIGNMENT.md), [`ADM-FACILITY-OCCUPANCY`](workorders/ADM-FACILITY-OCCUPANCY.md), [`ADM-FACILITY-BEDS-MANAGEMENT`](workorders/ADM-FACILITY-BEDS-MANAGEMENT.md) · **Status:** ✅ 📝

**User story:** Jako Administrator, chcę prowadzić rejestr pięter, pokoi i łóżek oraz widzieć obłożenie bez ręcznego liczenia, aby wiedzieć, gdzie mogę przyjąć nowego pensjonariusza.

**Kryteria akceptacji:**
- **AC1:** Hierarchia organizacja → piętro → pokój → łóżko; numer pokoju unikalny w placówce, etykieta łóżka unikalna w pokoju.
- **AC2:** Jedno łóżko ma co najwyżej jednego aktywnego pensjonariusza, jeden pensjonariusz — co najwyżej jedno aktywne łóżko (wymuszane na poziomie bazy).
- **AC3a (Optymalizacja przydziału — 📝 2026-10-26):** Przycisk „Optymalizuj przydział łóżek” otwiera listę propozycji przeniesień (zgodność płci w pokojach wieloosobowych, osoby o ograniczonej mobilności i ZSN na parterze). Propozycja to pole wyboru z trasą „skąd → dokąd”, pod nią podopieczny („Nazwisko Imię”) i uzasadnienie. Analiza jest deterministyczna, bez modelu AI; przeniesienie wykonuje się dopiero po zatwierdzeniu wybranych propozycji. Przycisk posiada tooltip opisujący działanie algorytmu, a reguły przydziału (zgodność płciowa, preferencja parteru) są konfigurowane w panelu ustawień placówki (`/admin/settings`).
- **AC4:** Liczba wolnych łóżek wyliczana z aktywnych przypisań i aktualna natychmiast po zmianie.
- **AC5:** Widok kafelków i tabeli z filtrowaniem po piętrze, sektorze, obłożeniu i frazie.
- **AC6 (Nazwa sektora — 📝 2026-10-26):** Sektor jest pokazywany tak, jak go nazwano (np. „A”, „Skrzydło Północne”), bez dopisywanego przedrostka „Sektor”. Przedrostek wpisany przez użytkownika (formularz, import, polecenie głosowe) jest usuwany przy zapisie; dane zapisane wcześniej porządkuje migracja `20261026160000_rooms_sector_strip_prefix`. Brak sektora to „—”.

#### [SC-ADM-11] Kreator przyjęcia pensjonariusza z sugestią łóżka
🔗 **Kontrakt:** `ADM-RESIDENT-ADD`, `ADM-BED-ASSIGNMENT`, `SEC-PESEL-HASH` · **WO:** [`ADM-RESIDENT-WIZARD`](workorders/ADM-RESIDENT-WIZARD.md), [`ADM-AI-BED-ALLOCATION`](workorders/ADM-AI-BED-ALLOCATION.md); commit `ADM-RESIDENT-ADMISSION-CARD` · **Status:** ✅ 📝

**User story:** Jako Administrator, chcę przyjąć pensjonariusza w jednym kreatorze (dane → łóżko → oświadczenia), z podpowiedzią najlepszego wolnego łóżka, aby przyjęcie było szybkie i nie kończyło się kolizją przypisań.

**Kryteria akceptacji:**
- **AC1:** Krok 1 waliduje PESEL i uzupełnia datę urodzenia i płeć; poziom opieki i pakiet ZSN.
- **AC2:** Krok 2 sugeruje łóżko według reguł: zgodność płci w pokoju wieloosobowym, mobilność (osoby leżące bliżej parteru), grupowanie ZSN.
- **AC3:** Utworzenie pensjonariusza i przypisanie łóżka to jedna atomowa transakcja (`admit_resident_with_bed`) — kolizja = rollback z czytelnym komunikatem.
- **AC4:** Ekran sukcesu prowadzi do karty pensjonariusza; umowa jako załącznik w karcie.
- **AC5:** Ekran sukcesu kreatora posiada spójny nagłówek podsumowania zakończenia procedury (brak rozjazdu z numeracją „Krok 3 z 3”) oraz przyciski z tokenem `text-primary-foreground` (brak białego tekstu na jasnej mięcie w motywie ciemnym).

#### [SC-ADM-12] Import/eksport struktury placówki
🔗 **Kontrakt:** `ADM-FACILITY-MANAGE`, `ADM-FACILITY-OCCUPANCY` · **WO:** [`ADM-FACILITY-IO-VOICE`](workorders/ADM-FACILITY-IO-VOICE.md) · **Status:** ✅ 📝

**User story:** Jako Administrator nowej placówki, chcę wyeksportować strukturę pokoi do arkusza lub zaimportować ją z pliku Excel, aby nie wpisywać całego budynku ręcznie i mieć kopię zapasową konfiguracji.

**Kryteria akceptacji:**
- **AC1:** Eksport struktury do XLSX (arkusze Pokoje i Łóżka ze statusem zajętości) i JSON; szablon XLSX do pobrania.
- **AC2:** Import dwuetapowy: dry-run z wykrywaniem kolizji numerów i etykiet, potem atomowy commit.
- **AC3:** Wyłączenie dyktowania głosowego pokoi (ADM-FACILITY-REMOVE-VOICE): ewidencja struktury placówki opiera się wyłącznie o deterministyczne formularze i import Excel.

#### [SC-ADM-13] Masowy import pensjonariuszy z pliku
🔗 **Kontrakt:** `ADM-RESIDENT-ADD`, `SEC-PESEL-HASH` · **WO:** [`ADM-BULK-IMPORT`](workorders/ADM-BULK-IMPORT.md) · **Status:** ✅ 📝 — zrealizowane w `BulkImportDialog`, testy w `bulk_import.test.ts` oraz E2E w `admin-export-import.spec.ts`

**User story:** Jako Administrator placówki przechodzącej z papieru lub innego systemu, chcę zaimportować listę pensjonariuszy z pliku Excel/CSV z podglądem błędów, aby uruchomić placówkę w jeden dzień.

**Kryteria akceptacji:**
- **AC1:** Dry-run: parsowanie `.xlsx`/`.csv`, walidacja PESEL, wykrycie duplikatów w pliku i w placówce.
- **AC2:** Podgląd wierszy poprawnych i błędnych z opisem problemu.
- **AC3:** Zapis wyłącznie poprawnych wierszy w jednej transakcji z wpisem w `audit_logs` (liczba rekordów, bez PII). Konflikt przy zapisie pozostawia bazę w stanie sprzed importu.
- **AC4:** Szablon pliku do pobrania z panelu.
- **AC5:** Jeśli import przekracza limit miejsc placówki (`resident_limit`), kierownik widzi ostrzeżenie i świadomie potwierdza zapis. Przekroczenie trafia do audytu i powiadamia kierownika i administratora platformy. Limit zmienia wyłącznie administrator platformy zgodnie z `ADM-CAPACITY-LIMIT`.

#### [SC-ADM-14] Bezpieczny eksport danych placówki
🔗 **Kontrakt:** `ADM-FACILITY-MANAGE`, `SEC-NO-PII-LOGS`, `MDR-VOCABULARY` · **WO:** [`ADM-DATA-EXPORT`](workorders/ADM-DATA-EXPORT.md) · **Status:** ✅ 📝 — zrealizowane w `ExportDataDialog`, testy w `data_export.test.ts` oraz E2E w `admin-export-import.spec.ts`

**User story:** Jako Administrator, chcę wygenerować zestawienie podopiecznych i obłożenia (XLSX/CSV/PDF), aby przekazać je do rozliczeń lub kontroli bez ręcznego przepisywania.

**Kryteria akceptacji:**
- **AC1:** Filtry: aktywni / zarchiwizowani / wszyscy, tylko ZSN.
- **AC2:** Formaty XLSX, CSV (UTF-8 z BOM), JSON/PDF.
- **AC3:** Każdy eksport rejestrowany w `audit_logs` bez danych osobowych.

#### [SC-ADM-15] Zarządzanie kontami personelu i zaproszeniami ról
🔗 **Kontrakt:** `ORG-ISOLATION`, `SEC-SESSION`, `CONSENT-GRANTOR` (podział `legal_guardian` / `family`) · **WO:** [`NUR-STAFF-MANAGEMENT`](workorders/NUR-STAFF-MANAGEMENT.md); PR #63, #72, #75 · **Status:** ✅ 📝

**User story:** Jako Administrator placówki, chcę zapraszać personel i kolejnych administratorów, resetować im hasła i zawieszać konta, aby samodzielnie obsługiwać rotację pracowników bez angażowania Silver Care.

**Kryteria akceptacji:**
- **AC1:** Reset hasła (link albo hasło tymczasowe z wymuszoną zmianą).
- **AC2:** Odwracalne zawieszenie / przywrócenie konta z potwierdzeniem.
- **AC3:** Operacje na użytkownikach innej placówki kończą się 403. Próba wysłania zaproszenia bliskiego do pensjonariusza obcej placówki zwraca 404 (taka sama odpowiedź jak dla nieistniejącego, brak wyroczni istnienia rekordów).
- **AC4:** Zaproszenie bliskiego rozróżnia rolę `legal_guardian` i `family`; rola z zaproszenia jest zachowywana także przy realizacji przez Google OAuth (`/auth/callback`).
- **AC5:** Każda akcja w `audit_logs` bez PII.

#### [SC-ADM-16] Szybka edycja danych pensjonariusza (inline i panel boczny)
🔗 **Kontrakt:** `ADM-RESIDENT-ADD`, `SEC-NO-PII-LOGS` · **WO:** [`UI-GRANULAR-EDITING`](workorders/UI-GRANULAR-EDITING.md) · **Status:** ✅ 📝

**User story:** Jako Administrator, chcę edytować poziom opieki, ZSN i podstawowe dane pensjonariusza bez opuszczania listy, aby drobne korekty zajmowały sekundy.

**Kryteria akceptacji:**
- **AC1:** Edycja w miejscu: poziom opieki, ZSN, uwagi; panel boczny dla danych profilu.
- **AC2:** Aktualizacja optymistyczna z rollbackiem i komunikatem przy błędzie.
- **AC3:** Uprawnienia zgodne z `MATRIX`; każda zmiana w `audit_logs` z listą zmienionych pól, bez wartości wrażliwych.

#### [SC-ADM-17] Pełnofunkcyjna wyszukiwarka globalna (Command Palette / Spotlight Cmd+K)
🔗 **Kontrakt:** `UI-TEMPLATE-ALIGNMENT`, `UI-ACCESSIBILITY`, `ORG-ISOLATION`, `SEC-NO-PII-LOGS`, `MDR-VOCABULARY` · **WO:** [`UI-GLOBAL-SEARCH`](workorders/UI-GLOBAL-SEARCH.md) · **Status:** ✅ 📝

**User story:** Jako Administrator lub Członek Personelu, chcę błyskawicznie przeszukiwać cały system (podopiecznych, pokoje i łóżka, plan dnia, raporty, personel, a dla superadmina placówki) za pomocą skrótu Cmd+K / Ctrl+K lub przycisku w nagłówku, aby nawigować po placówce w ułamku sekundy bez przeklikiwania menu.

**Kryteria akceptacji:**
- **AC1 (Uniwersalny kontrakt i kategoryzacja):** Wyniki są pogrupowane w kategorie (`residents`, `facility`, `agenda`, `reports`, `staff`, `organizations`) z czytelnymi badge'ami i metadanymi.
- **AC2 (Bezpieczeństwo i RODO):** Wyszukiwanie jest ściśle izolowane do `organization_id` bieżącego użytkownika (poza rolą `super_admin`). Brak wyszukiwania po PESEL w plaintext, zero-PII w logach systemowych.
- **AC3 (Słownictwo i brak danych medycznych):** Całkowity zakaz słowa „pacjent”; podtytuły raportów i aktywności nie zawierają danych medycznych ani diagnostycznych.
- **AC4 (Ergonomia Spotlight i dostępność):** Obsługa skrótu `Cmd+K` / `Ctrl+K`, nawigacja strzałkami `ArrowUp` / `ArrowDown`, wybór klawiszem `Enter`, zamykanie `Escape`, 4 stany UI (loading, empty, success, error) oraz szybkie filtry kategorii.

#### [SC-ADM-18] Trwałe zapamiętywanie preferencji widoku UI (Kafelki / Tabela / Obchód)
🔗 **Kontrakt:** `UI-TEMPLATE-ALIGNMENT`, `UI-ACCESSIBILITY` · **WO:** [`UI-PERSISTENT-VIEW-PREFERENCES`](workorders/UI-PERSISTENT-VIEW-PREFERENCES.md) · **Status:** ✅ 📝

**User story:** Jako Użytkownik systemu (Administrator lub Personel), chcę, aby raz wybrany tryb wyświetlania danych (np. kafelki vs tabela w strukturze placówki, obchód vs lista na tablicy personelu, kafelki vs tabela na liście pensjonariuszy i organizacji) był trwale zapamiętany w mojej przeglądarce, aby przy kolejnym otwarciu widoku nie musieć ponownie przełączać go ręcznie.

**Kryteria akceptacji:**
- **AC1 (Trwałość preferencji):** Każda zmiana trybu wyświetlania (`viewMode`) jest automatycznie zapisywana w pamięci lokalnej z unikalnym prefiksem kontekstu.
- **AC2 (Domyślny stan przy ponownym wejściu):** Po odświeżeniu strony lub powrocie z innej podstrony interfejs automatycznie ładuje ostatnio wybrany tryb widoku.
- **AC3 (Brak błędów hydratacji SSR):** Inicjalizacja stanu w Next.js nie powoduje błędów hydratacji ani migotania (flicker) przy renderowaniu serwerowym.
- **AC4 (Pokrycie kluczowych widoków):** Mechanizm obejmuje strukturę placówki (`/admin/facility` — pokoje grid/table), tablicę personelu (`/staff` — rounds/standard), organizacje (`/admin/organizations` — cards/table) oraz listę pensjonariuszy (`/admin/residents` — cards/table).

#### [SC-ADM-19] Wypis pensjonariusza, rejestracja zgonu i zakończenie umowy
🔗 **Kontrakt:** `ADM-ARCHIVE`, `ADM-BED-ASSIGNMENT` · **WO:** [`ADM-RESIDENT-DISCHARGE-LIFECYCLE`](workorders/ADM-RESIDENT-DISCHARGE-LIFECYCLE.md) · **Status:** ✅ 📝

**User story:** Jako Administrator placówki, chcę mieć możliwość zarejestrowania wypisu pensjonariusza, oznaczenia zgonu lub zakończenia umowy z podaniem daty i powodu zerwania/rozwiązania umowy w zintegrowanym kreatorze (Wariant A), aby pobyt został formalnie zamknięty, zajmowane łóżko natychmiast zwolnione, zdarzenie odnotowane w historii i statystykach placówki, a rodzina zachowała wgląd do historii pobytu w trybie read-only (Wariant B).

**Kryteria akceptacji:**
- **AC1 (Procedura wypisu i powody rozwiązania):** Administrator ma dostęp do akcji „Zakończ pobyt” na karcie pensjonariusza. Zintegrowany formularz wymaga podania daty zakończenia (`contract_end_date`) oraz ustandaryzowanego powodu rozwiązania umowy (`contract_end_reason`: `death`, `family_request`, `transfer`, `non_payment`, `health_improvement`, `other`).
- **AC2 (Rejestracja zgonu — Wariant A):** W przypadku wyboru powodu `death` formularz dynamicznie odsłania i wymaga podania daty zgonu (`death_date`). Zdarzenie jest rejestrowane z należytą powagą i neutralnością emocjonalną (zgodnie z ADR-005 i ADR-011).
- **AC3 (Automatyczne zwolnienie łóżka):** Zakończenie pobytu atomowo zamyka aktywne przypisanie do łóżka pensjonariusza (`bed_assignments.unassigned_at = now()`), przywracając łóżko do puli wolnych miejsc placówki.
- **AC4 (Wgląd rodziny read-only — Wariant B):** Wypis i zakończenie umowy nie ustawiają automatycznie `archived_at` — bliscy w Portalu Rodziny zachowują dostęp w trybie tylko do odczytu (read-only) do czasu ręcznej archiwizacji (`ADM-ARCHIVE`). Zdarzenie rejestrowane jest w `resident_events` (`contract_ended` i/lub `death`) na potrzeby modułu BI i wskaźników rotacji.
- **AC5 (Ślad audytowy i ochrona danych):** Całość operacji jest rejestrowana w `audit_logs` pod akcją `RESIDENT_DISCHARGE` bez wycieku danych wrażliwych. W trybie impersonacji Super Admina akcja jest zablokowana.
- **AC6 (Operacyjna inicjacja przy zgonie przez personel — `ADM-RESIDENT-LIFECYCLE-DISCHARGE`):** Rola `nurse` na karcie aktywnego podopiecznego ma dostęp wyłącznie do operacyjnej inicjacji zgłoszenia zgonu („Zgłoś zgon”), bez możliwości edycji danych podopiecznego ani rozwiązywania umowy z innych powodów. Zgłoszenie w jednej transakcji rejestruje oczekujące zgłoszenie w tabeli dostępnej wyłącznie dla personelu (`resident_death_reports`, bez dostępu dla `family` i `legal_guardian`), zapisuje zdarzenie `death_reported` w `resident_events`, generuje w agendzie personelu (`agenda_items`, `family_visible = false`) pakiet zadań procedury po zgonie (karta zgonu, depozyt rzeczy osobistych, sanityzacja łóżka/pokoju) i zapisuje ślad audytowy `RESIDENT_DEATH_REPORTED` w `audit_logs`. Formalne zatwierdzenie zgonu, zamknięcie umowy i zwolnienie łóżka (`bed_assignments.unassigned_at = now()`) wykonuje Kierownik placówki (`org_admin`), który może również anulować omyłkowe zgłoszenie (`RESIDENT_DEATH_REPORT_CANCELLED`, z usunięciem wyłącznie zadań powiązanych ze zgłoszeniem).

#### [SC-ADM-20] Wspólna karta podopiecznego dla personelu (widoczność sekcji według roli)
🔗 **Kontrakt:** brak REQ (proponowany nowy: `ADM-RESIDENT-CARD-VISIBILITY`; wdraża reguły: `ORG-ISOLATION`, `SEC-PESEL-HASH`, `MDR-NO-INTERPRETATION`, `UI-ACCESSIBILITY`, `UI-TEMPLATE-ALIGNMENT`) · **WO:** [`UI-RESIDENT-CARD`](workorders/UI-RESIDENT-CARD.md) · **Status:** 📝 PROPOZYCJA

> ℹ️ Nowy `@REQ` wymaga zmiany `contracts/` (lista sekcji karty z rolami, w `presentation.contract.mjs`), czyli okna kontraktowego otwartego przez człowieka. Do tego czasu story opiera się na istniejącej macierzy uprawnień (`roles.contract.mjs`).

**User story:** Jako Kierownik Placówki lub Członek Personelu opiekuńczego, chcę z wyszukiwarki globalnej, tablicy dyżuru i listy podopiecznych otwierać jedną, wspólną kartę podopiecznego, w której każdy widzi wyłącznie sekcje i dane, do których kontrakt daje jego roli dostęp do odczytu, aby szybko znaleźć potrzebne informacje bez dostępu do danych, których nie powinien widzieć (kontakty bliskich, umowy i opłaty, zgody), a placówka utrzymywała jeden spójny widok zamiast osobnych ekranów dla każdej roli.

**Kryteria akceptacji:**
- **AC1 (Jedna karta, dwie trasy):** Ten sam komponent karty jest renderowany pod `/admin/residents/{id}` (kierownik, a także superadmin w trybie impersonacji — tylko do odczytu) i `/staff/residents/{id}` (personel opiekuńczy), każdy w swojej powłoce nawigacyjnej. Konta spoza personelu z kontraktu (rodzina, opiekun prawny, konto bez roli) dostają odmowę **zanim** powstanie zapytanie do bazy.
- **AC2 (Widoczność sekcji z kontraktu):** Lista sekcji danej roli pochodzi z kontraktu, a nie z komponentu: Przegląd (dane ogólne, poziom opieki, ZSN, status), Łóżko i pokój, metryki behawioralne oraz skróty do raportów i planu dnia — dla kierownika i personelu; Bliscy i kontakty, Umowa i pakiety, Zdarzenia pobytu, zarządzanie Opaską oraz akcje edycji i wypisu — wyłącznie dla kierownika. Walidator kontraktu odrzuca sekcję, której rola nie ma prawa odczytu w macierzy uprawnień.
- **AC3 (Minimalizacja danych):** Karta pobiera jawną listę kolumn dozwolonych dla roli, nigdy `select('*')`. `pesel_hash` nie trafia do komponentów klienckich ani do odpowiedzi. Sekcje niedostępne dla roli nie są w ogóle pobierane z bazy (obrona w głębi obok RLS).
- **AC4 (Granica MDR):** Karta podaje fakty, bez ocen stanu zdrowia i bez wykresów sugerujących trend (ADR-005); kolor nie niesie oceny; słowo „pacjent” jest zakazane. Metryki fizjologiczne nie są prezentowane w pierwszej wersji (do decyzji, patrz WO).
- **AC5 (Podopieczny po zgonie lub w archiwum):** Karta otwiera się tylko do odczytu z neutralną plakietką statusu („Zgon”, „Zarchiwizowany”, „Wypisany”); personel opiekuńczy nie ma na niej żadnych akcji zapisu.
- **AC6 (Nawigacja według roli):** Wyniki wyszukiwarki, tablica dyżuru i lista podopiecznych prowadzą do trasy właściwej dla roli (kierownik → `/admin/residents/{id}`, personel → `/staff/residents/{id}`).
- **AC7 (Norma UI i dostępność):** Zakładki obsługiwane klawiaturą, cele dotykowe `min-h-touch`, tekst ≥12px, kolory z tokenów, 4 stany UI (loading, empty, success, error); brak zapisu danych osobowych w logach (`SEC-NO-PII-LOGS`).
- **AC8 (ZSN tylko do odczytu dla personelu — 📝 2026-11-06):** Status ZSN wynika z dokumentacji przyjęcia i późniejszych dokumentów potwierdzających, więc zmienia go wyłącznie rola z prawem zapisu podopiecznego (Kierownik placówki). Personel opiekuńczy widzi wartość („Tak”/„Nie”) bez przełącznika, a API odrzuca jego próbę zapisu. Zapis, który nie zmienił wiersza, jest błędem, a nie sukcesem.
- **AC9 (Uwagi przyjęciowe — 📝 2026-11-06):** Treść wpisana przy przyjęciu („Uwagi przyjęciowe” w kreatorze) ma na karcie tę samą nazwę. Nie pochodzi z notatek głosowych.
- **AC10 (Notatka głosowa z karty — 📝 2026-11-06):** Personel nagrywa notatkę głosową o podopiecznym prosto z nagłówka karty („Nagraj notatkę”); identyfikator podopiecznego przekazuje interfejs (`VOICE-ZERO-GUESSING`). Przycisku nie ma w trybie podglądu (impersonacja).
- **AC11 (Edycja tylko w oknie „Edytuj” — 📝 2026-11-17):** Pola karty podopiecznego (dane ogólne, ZSN, poziom opieki, źródło pozyskania, źródło finansowania, zdjęcie, uwagi) zmienia się w oknie „Edytuj”. Widok karty tylko wyświetla dane — bez przycisków „Zmień” i przełączników przy pojedynczych polach (decyzja Michała z 2026-11-17).

#### [SC-ADM-21] Sekcja „Zadania” na karcie podopiecznego i wpływ przekazania zmiany na kartę
🔗 **Kontrakt:** brak REQ (proponowany nowy: `ADM-RESIDENT-CARD-TASKS`; rozszerza `ADM-RESIDENT-CARD-VISIBILITY`) · **ADR:** ADR-021 · **Status:** 📝 PROPOZYCJA

> ℹ️ Wymaga dopisania sekcji `tasks` do `RESIDENT_CARD_SECTIONS` i zasobu `shift_tasks` w `MATRIX` — okno kontraktowe otwiera człowiek.

**User story:** Jako Członek Personelu opiekuńczego lub Kierownik Placówki, chcę na karcie podopiecznego widzieć jego otwarte zadania, historię wykonanych zadań i ostatnie przekazania zmiany, które go dotyczyły, aby przed podejściem do seniora wiedzieć, co jest do zrobienia i co działo się na poprzednich zmianach.

**Kryteria akceptacji:**
- **AC1 (Nowa sekcja):** Sekcja „Zadania” dla `nurse` i `org_admin`: otwarte zadania podopiecznego (termin, przypisanie, źródło), wykonane z ostatnich 7 dni, przycisk „Dodaj zadanie” z kontekstem tego podopiecznego. Walidator kontraktu odrzuca sekcję bez prawa odczytu `shift_tasks` w `MATRIX`.
- **AC2 (Przekazania):** Sekcja pokazuje odcinki przekazań zmiany dotyczące podopiecznego z ostatnich 3 dób, z autorem, zmianą i znacznikiem „wymaga uwagi” (automatycznym przy otwartym zadaniu albo ręcznym, `SC-NUR-12/AC5`).
- **AC3 (Raporty i plan dnia):** Sekcja „Raporty i plan dnia” pokazuje raport dobowy oraz komunikat o obchodzie z `SC-NUR-14`, gdy raportu z notatek nie było.
- **AC4 (Nieobecność):** Status nieobecności (szpital, przepustka) widoczny w „Przeglądzie” wyłącznie dla personelu; nie jest przechowywany w tabeli `residents`, którą czytają bliscy.
- **AC5 (Granica bliskich):** Zadania i przekazania nie są dostępne dla `family` ani `legal_guardian` — ani na karcie, ani w RLS/API, ani w `/family/agenda`.
- **AC6 (Granica MDR i norma UI):** Fakty bez ocen stanu zdrowia, kolor nie niesie oceny (priorytet zadania w tonach `neutral`/`brand`), wzorce z `components/patterns/`, 4 stany UI.

#### [SC-ADM-22] Limit miejsc placówki: przekroczenie z ostrzeżeniem dla kierownika i super admina
🔗 **Kontrakt:** brak REQ (proponowany nowy: `ADM-CAPACITY-LIMIT`; nowe powiadomienie w `notifications.contract.mjs`; wdraża: `ORG-ISOLATION`, `NTF-NO-PII`) · **Status:** 📝 PROPOZYCJA

> ℹ️ Decyzja Michała z 2026-10-29: łóżka określają limit przyjęcia, czyli maksymalną liczbę podopiecznych. Limit ustawia super admin, a kierownik może go przekroczyć z ostrzeżeniem. Nowe powiadomienie wymaga okna kontraktowego otwartego przez człowieka.

**Stan zastany (audyt 2026-10-29):**
1. Przyjęcie pojedynczego podopiecznego (`admitResidentAction`) nie sprawdza limitu.
2. Masowy import po przekroczeniu po cichu podnosi `resident_limit` do liczby aktywnych podopiecznych (`bulk-import.ts`). Kierownik nadpisuje w ten sposób decyzję super admina, który o tym nie wie.
3. Polityka RLS `organizations_update` pozwala `org_admin` zmienić `resident_limit` własnej placówki bezpośrednio przez API.
4. Dodawanie pokoi i łóżek (`createRoomWithBedsAction`) nie ma związku z limitem.

**User story:** Jako Administrator platformy (super admin), chcę ustalić limit miejsc placówki i wiedzieć, kiedy placówka go przekracza; jako Kierownik placówki chcę móc dodać łóżko albo przyjąć podopiecznego ponad limit, gdy sytuacja tego wymaga, ze świadomym potwierdzeniem, aby limit pozostawał decyzją super admina, a nie blokował pracy placówki.

**Scenariusze:**
- **Przypadek 1 (Łóżka ponad limit):** Limit 50, placówka ma 49 łóżek. Kierownik dodaje pokój z 4 łóżkami.
  *Then:* Przed zapisem widzi: „Placówka będzie miała 53 łóżka przy limicie miejsc 50.” Po potwierdzeniu pokój zostaje zapisany, a kierownik i super admin dostają powiadomienie.
- **Przypadek 2 (Przyjęcie bez łóżka ponad limit):** Limit 50, aktywnych podopiecznych 50. Kierownik przyjmuje kolejną osobę bez przypisania łóżka.
  *Then:* Ostrzeżenie przed zatwierdzeniem; po potwierdzeniu przyjęcie i powiadomienie.
- **Przypadek 3 (Masowy import ponad limit):** Import 10 osób przy 5 wolnych miejscach.
  *Then:* Podgląd importu pokazuje przekroczenie o 5. Po potwierdzeniu import przechodzi, a `resident_limit` **się nie zmienia**.
- **Przypadek 4 (Próba zmiany limitu przez kierownika):** Kierownik wysyła przez API `UPDATE organizations SET resident_limit = 80`.
  *Then:* Baza odrzuca zmianę; limit zmienia wyłącznie super admin.

**Kryteria akceptacji:**
- **AC1 (Limit = łóżka = podopieczni):** `resident_limit` to maksymalna liczba łóżek i maksymalna liczba aktywnych podopiecznych placówki.
- **AC2 (Tylko super admin zmienia limit):** Zmianę `resident_limit` przez inną rolę odrzuca baza (trigger albo uprawnienia kolumny), niezależnie od polityki RLS na wierszu. Masowy import nie zmienia limitu.
- **AC3 (Ostrzeżenie przed zatwierdzeniem):** Dodanie łóżek, przyjęcie albo import, po którym liczba łóżek lub aktywnych podopiecznych przekroczy limit, pokazuje kierownikowi ostrzeżenie z liczbami („będzie X przy limicie Y”) i wymaga świadomego potwierdzenia. Bez potwierdzenia nic nie jest zapisywane.
- **AC4 (Powiadomienie dla obu ról):** Po zatwierdzeniu przekroczenia powstaje wpis w `audit_logs` (`ORGANIZATION_CAPACITY_EXCEEDED`, bez danych osobowych: limit, liczba łóżek, liczba podopiecznych, rodzaj operacji) i powiadomienie do kierownika placówki oraz super admina (nowy wpis w katalogu powiadomień, `containsPersonalData: false`).
- **AC5 (Widoczność u super admina):** Lista i karta placówek pokazują plakietkę „Ponad limit” (ton `brand`, nie czerwień) i obłożenie „X / Y”.
- **AC6 (Granice):** Izolacja placówek (`ORG-ISOLATION`); powiadomienie bez imion i nazwisk (`NTF-NO-PII`); E2E dla kierownika (ostrzeżenie i potwierdzenie) i super admina (plakietka, powiadomienie).

#### [SC-ADM-23] Plan opieki podopiecznego — rejestr zadań standardowych (komponent rozwojowy)
🔗 **Kontrakt:** brak REQ (proponowany nowy: `ADM-CARE-PLAN-TASKS`) · **ADR:** ADR-021 (uzupełnienie 2026-10-30) · **Status:** 📝 PROPOZYCJA

> ℹ️ Decyzja Michała z 2026-10-30: zadania standardowe wynikające ze stanu podopiecznego, zaleceń lekarza i harmonogramu przyjmowania leków będą definiowane i standaryzowane przy rozbudowie karty podopiecznego. Ten komponent jest **wydzielony** jako rejestr źródeł zadań, żeby kolejne rodzaje dołączać bez przebudowy modułu zadań. Pierwszy etap obejmuje tylko szablony zadań per profil opieki; zalecenia lekarza i harmonogram leków wymagają osobnej decyzji (patrz AC6).

**User story:** Jako kierownik placówki chcę zdefiniować zadania standardowe — dla profilu opieki (np. „osoba leżąca: zmiana pozycji co 2 godziny”) albo dla konkretnego podopiecznego — aby system sam umieszczał je w planie każdej zmiany i nic nie zależało od pamięci personelu.

**Kryteria akceptacji:**
- **AC1 (Rejestr źródeł):** Zadania standardowe pochodzą z jawnego rejestru źródeł planu opieki; każde źródło ma typ (`CARE_PROFILE_TEMPLATE` w pierwszym etapie; zarezerwowane na później: `RESIDENT_CARE_ITEM`, `MEDICAL_ORDER`, `MEDICATION_SCHEDULE`), właściciela (kto zdefiniował) i datę obowiązywania.
- **AC2 (Szablony placówki):** Kierownik placówki definiuje szablon: treść, profil opieki (`walking`/`sitting`/`bedridden`/`hospice`) albo konkretny podopieczny, harmonogram (które zmiany, godziny albo „co N godzin”), okres obowiązywania. **Szablony definiuje placówka — system nie podpowiada czynności opiekuńczych na podstawie stanu zdrowia** (granica MDR).
- **AC3 (Generowanie planu):** Przy tworzeniu planu zmiany (`SC-NUR-13`) system tworzy instancje zadań z obowiązujących szablonów dla obecnych podopiecznych (bez hospitalizowanych i nieobecnych — `SC-ADM-21/AC4`), ze źródłem `CARE_PLAN` i odwołaniem do szablonu. Instancje podlegają akceptacji kierownika zmiany jak każde zadanie.
- **AC4 (Zmiana szablonu):** Zmiana albo wyłączenie szablonu działa od kolejnych zmian; już zaplanowane i rozliczone zadania nie są modyfikowane. Każda zmiana szablonu w `audit_logs`.
- **AC5 (Karta podopiecznego):** Sekcja „Zadania” na karcie (`SC-ADM-21`) pokazuje obowiązujące zadania standardowe podopiecznego (z profilu i indywidualne) z informacją o źródle.
- **AC6 (Źródła medyczne — osobna decyzja):** `MEDICAL_ORDER` (zalecenia lekarza) i `MEDICATION_SCHEDULE` (harmonogram przyjmowania leków) to dane art. 9 i obszar bliski granicy MDR. Przed włączeniem wymagają osobnego ADR i oceny prawnej: system wyłącznie **odwzorowuje** zalecenia wprowadzone przez uprawnioną osobę, nie wylicza dawek, nie sprawdza interakcji, nie generuje alertów na podstawie metryk i nie pokazuje tych danych bliskim.

#### [SC-ADM-24] Źródło finansowania pobytu podopiecznego
🔗 **Kontrakt:** `ADM-RESIDENT-FUNDING` · **Status:** 📝 PROPOZYCJA

> ℹ️ Decyzja Michała z 2026-11-16: dotychczasowe pole `contract_source` (Internet, Polecenie, Szpital, MOPS, Polecenie rodziny, Inne) to **kanał pozyskania**, a karta podpisywała je „Źródło finansowania” i przy braku danych pokazywała zmyślone „private”. Finansowanie pobytu to osobna informacja i dostaje osobne pole.

**User story:** Jako kierownik placówki chcę zapisać, kto finansuje pobyt podopiecznego (prywatnie, gmina, współfinansowanie), oddzielnie od tego, skąd podopieczny do nas trafił, aby rozliczenia i statystyki umów nie mieszały dwóch różnych informacji.

**Kryteria akceptacji:**
- **AC1 (Wartości):** Źródło finansowania przyjmuje wyłącznie: **Prywatnie (podopieczny lub rodzina)**, **Gmina / MOPS**, **Współfinansowanie (prywatnie + gmina)**, **Inne**. Inną wartość odrzuca baza (ograniczenie `CHECK`).
- **AC2 (Brak danych):** Puste pole jest pokazywane jako „Brak danych”, nigdy jako wartość domyślna ani zgadywana. Migracja nie nadaje wartości istniejącym podopiecznym.
- **AC3 (Dostęp):** Pole czyta i zmienia wyłącznie kierownik placówki — w sekcji karty „Umowa i pakiety” (`RESIDENT_CARD_SECTIONS.contract`) i w kreatorze przyjęcia. Pielęgniarka, rodzina i opiekun prawny go nie widzą; kolumna nie trafia do jawnej listy kolumn innych ról (`SC-ADM-20`).
- **AC4 (Źródło pozyskania):** Dotychczasowe `contract_source` jest podpisane w interfejsie „Źródło pozyskania”; przy braku danych „Brak danych” zamiast „private”.
- **AC5 (Ślad):** Zmiana źródła finansowania na istniejącym podopiecznym zapisuje wpis w `audit_logs` bez danych osobowych (identyfikator podopiecznego, stara i nowa wartość kodu).

#### [SC-ADM-25] Prywatne zdjęcie podopiecznego
🔗 **Kontrakt:** `ADM-RESIDENT-PHOTO` · **Status:** 📝 PROPOZYCJA

> ℹ️ Decyzja Michała z 2026-11-17: zdjęcia podopiecznych trafiały do publicznego bucketu `avatars` (plik widoczny dla każdego, kto zna adres), a polityki pozwalały każdemu zalogowanemu kontu — także bliskim — wgrać, nadpisać lub usunąć dowolne zdjęcie. Zdjęcia przechodzą do prywatnego bucketu z dostępem według roli i placówki.

**User story:** Jako kierownik placówki chcę dodać lub zmienić zdjęcie podopiecznego w oknie „Edytuj”, a jako placówka chcemy, żeby zdjęcie widzieli tylko personel i powiązani bliscy, aby wizerunek podopiecznego nie był dostępny publicznie.

**Kryteria akceptacji:**
- **AC1 (Prywatny bucket):** Zdjęcia leżą w prywatnym buckecie; publiczny adres nie zwraca pliku. Ścieżka: `<organization_id>/<resident_id>/<plik>`.
- **AC2 (Zapis):** Wgrywa, zmienia i usuwa zdjęcie wyłącznie kierownik placówki, tylko dla podopiecznego swojej placówki (polityki `storage.objects` sprawdzają rolę z `app_metadata` i placówkę ze ścieżki).
- **AC3 (Odczyt):** Personel placówki i bliscy z aktywnym powiązaniem lub w oknie retencji (`SC-FAM-07`) widzą zdjęcie przez krótkotrwały podpisany link; brak zdjęcia = inicjał, bez zdjęcia zastępczego udającego podopiecznego.
- **AC4 (Gdzie się zmienia):** Okno „Edytuj” karty (`SC-ADM-20/AC11`) i kreator przyjęcia; widok karty tylko wyświetla.
- **AC5 (Migracja):** Istniejące zdjęcia z bucketu `avatars` przeniesione do prywatnego, publiczne kopie usunięte; `avatars` nie przyjmuje nowych zdjęć podopiecznych (zdjęcia personelu — osobna decyzja).

#### [SC-ADM-26] Rejestr urządzeń nagrywających
🔗 **Kontrakt:** `VOICE-DEVICE-REGISTRY` · **ADR:** ADR-022 · **Status:** 📝 PROPOZYCJA

**User story:** Jako kierownik placówki chcę zarejestrować urządzenia nagrywające placówki i unieważnić zgubione, aby do serwera trafiały nagrania wyłącznie z naszego sprzętu. Urządzenia są wspólne: autora nagrań ustala przedstawienie w sesji (`SC-NUR-17/AC5`).

**Kryteria akceptacji:**
- **AC1 (Rejestracja):** Kierownik placówki dodaje urządzenie z numerem z obudowy (np. „Stick 04”). System tworzy token urządzenia i pokazuje go raz, do wgrania na urządzenie. W bazie zostaje tylko skrót tokenu.
- **AC2 (Unieważnienie):** Kierownik placówki unieważnia token zgubionego albo wymienianego urządzenia. Historia zostaje: unieważnienie to `revoked_at`, nie usunięcie wiersza.
- **AC3 (Ewidencja wydania, opcjonalna):** Kierownik placówki albo kierownik zmiany może zapisać, komu wydał urządzenie, np. przy wydaniu na dłużej. Wpis ma początek i koniec, a jedno urządzenie ma w danej chwili najwyżej jeden aktywny wpis. Wpis nie wyznacza autora nagrań (ADR-022 pkt 4, decyzja Michała z 2026-11-19, zastępuje stały przydział z 2026-11-17).
- **AC4 (Urządzenia wspólne):** Urządzenia leżą w stacji. Każda osoba z personelu może wziąć dowolne, bez rejestrowania tego w systemie.
- **AC5 (Stan urządzeń):** Kierownik placówki widzi przy urządzeniu ostatni zrzut i liczbę przyjętych nagrań, opisowo. Jedyny alarm dotyczy sprzętu, który nie wrócił do stacji (`SC-ADM-27`). Personel widzi własne wpisy wydania. Bliscy nie mają dostępu.
- **AC6 (Audyt):** Rejestracja, unieważnienie i każdy wpis wydania trafiają do `audit_logs`.

> ℹ️ Do 2026-12-04 story miało ID `SC-ADM-24`, nadane dwukrotnie (także „Źródło finansowania pobytu podopiecznego”). Przenumerowane w oknie kontraktowym B1 (#355, decyzja D12 w [VOICE_DEVICES_STATION_REQUIREMENTS.md](architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md)); `VOICE-DEVICE-REGISTRY.source` wskazuje `SC-ADM-26`. Starsze odwołania `SC-ADM-24` w migracjach i testach rejestru urządzeń dotyczą tego story.

#### [SC-ADM-28] Zadania dla grupy z raportu operacyjnego
🔗 **Kontrakt:** `OPERATIONAL-REPORT-TASK-GROUPS` · **Status:** ✅ WDROŻONE

**User story:** Jako kierownik placówki chcę przejrzeć działania z raportu, poprawić treść i przydzielić wybrane zadania właściwej grupie, aby jej członkowie mogli je wykonać i sprawdzić źródło.

**Kryteria akceptacji:**
- Działania raportu są propozycjami. Przed zapisem można zmienić treść, wybrać lub zmienić grupę, odrzucić propozycję i zatwierdzić pozostałe wybrane pozycje.
- Aktywna domyślna grupa kategorii uzupełnia wybór. Przy braku domyślnej grupy wybór aktywnej grupy własnej placówki jest wymagany przed zatwierdzeniem.
- Zatwierdzone pozycje widać na liście grupy (`/staff/group-tasks`). Odnośnik do źródła respektuje dostęp do raportu. Ponowienie operacji zachowuje jeden zapis na propozycję.

#### [SC-ADM-27] Urządzenie nie wróciło do stacji: SMS do wskazanych numerów
🔗 **Kontrakt:** `VOICE-DEVICE-CHECKIN`, `VOICE-DEVICE-RETURN-ALERT`; powiadomienia `A6` (SMS), `A7`, `A8`, `A9` (e-mail awaryjny) w `NOTIFICATIONS` · **ADR:** ADR-022, ADR-005 (powiadomienie o sprzęcie, nie o podopiecznym) · **Status:** 📝 PROPOZYCJA

> ℹ️ Wymagania i decyzje: [VOICE_DEVICES_STATION_REQUIREMENTS.md](architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md), sekcje 3.3 i 3.4. Postępowanie po alercie: [procedury/ZGUBIENIE_URZADZENIA.md](procedury/ZGUBIENIE_URZADZENIA.md).

**User story:** Jako kierownik placówki chcę dostać SMS, gdy urządzenie nagrywające nie wróci do stacji godzinę po końcu zmiany, aby szybko je odnaleźć albo unieważnić, zanim zgubienie stanie się problemem z danymi.

**Kryteria akceptacji:**
- **AC1 (Zgłoszenie obecności):** Urządzenie w stacji zgłasza się serwerowi po odłożeniu i co 5 minut. Zgłoszenie zawiera tylko dane techniczne: baterię, liczbę niewysłanych notatek, wersję firmware'u i stan zegara.
- **AC2 (Liczenie):** Panel kierownika placówki pokazuje „W stacji: X z Y aktywnych” oraz przy każdym urządzeniu ostatnie zgłoszenie. Urządzenie jest „w stacji”, gdy zgłosiło się w ciągu ostatnich 15 minut.
- **AC3 (Reguła):** Po każdej zmianie z grafiku placówki, po ustawionym opóźnieniu (domyślnie 60 minut, zakres 30–180), system sprawdza urządzenia aktywne. Urządzenie bez zgłoszenia od 60 minut przed końcem zmiany trafia do SMS-a. Urządzenia unieważnione i oznaczone „w rezerwie” są pomijane. Strefa `Europe/Warsaw`, zmiana nocna przez północ i zmiana czasu działają poprawnie.
- **AC4 (Jeden SMS):** Każdy numer dostaje jeden SMS na zmianę, z listą wszystkich brakujących urządzeń. Gdy nie zgłosiło się żadne urządzenie, SMS mówi o możliwej awarii stacji albo sieci.
- **AC5 (Treść):** SMS zawiera etykiety urządzeń, nazwę zmiany i godzinę. Nie zawiera danych osobowych, nazwisk personelu ani linku.
- **AC6 (Konfiguracja):** Kierownik placówki włącza i wyłącza powiadomienia, ustawia opóźnienie i dodaje do 5 numerów z etykietą. Każdy numer potwierdza kodem SMS, a SMS testowy wysyła na żądanie. Numery widzi wyłącznie kierownik placówki, po zapisie zamaskowane. Usunięcie numeru kasuje go z bazy.
- **AC7 (Audyt):** Zmiany konfiguracji i każda wysyłka trafiają do `audit_logs` z identyfikatorem odbiorcy, bez numeru telefonu.
- **AC8 (Kanały zapasowe):** Kierownik placówki dostaje równolegle powiadomienie w aplikacji (A8). Gdy SMS do co najmniej jednego numeru nie powiedzie się mimo ponowień, kierownik dostaje jeden e-mail na zmianę (A9), także gdy zawiedzie kilka SMS-ów.
- **AC9 (Unieważnione urządzenie):** Zgłoszenie unieważnionego urządzenia w stacji wysyła kierownikowi placówki powiadomienie w aplikacji i e-mail.
- **AC10 (Sprzęt, nie ludzie):** Alert nie wskazuje, kto miał urządzenie, i nie trafia do żadnych zestawień o pracownikach.
- **AC11 (Dostawca):** Dostawca SMS działa w EOG, ma umowę powierzenia i jest na wykazie integratorów UKE.

### Domena 2 — Personel

#### [SC-NUR-07] Skrzynka wiadomości od rodzin (wyłącznie dla Kierownika / Administratora Placówki)
🔗 **Kontrakt:** `FAM-MESSAGES` · **WO:** [`NUR-MESSAGES-INBOX`](workorders/NUR-MESSAGES-INBOX.md) · **Status:** ✅ 📝

**User story:** Jako Kierownik / Administrator Placówki (`org_admin`), chcę widzieć wiadomości zostawione przez rodziny i odpowiadać na nie w wątkach, aby domknąć pętlę komunikacji z `SC-FAM-04` bez angażowania personelu opiekuńczego (`nurse`) i bez telefonów na dyżurkę.

**Kryteria akceptacji:**
- **AC1:** Widok `/admin/messages` z listą wątków per pensjonariusz, dostępny po stronie placówki wyłącznie dla roli `org_admin` w ramach własnej organizacji (`organization_id`). Rola `nurse` nie ma dostępu do odczytu ani wysyłania wiadomości w `family_messages`.
- **AC2:** Odpowiedź kierownika placówki (`org_admin`) dołącza do wątku; wiadomości pozostają niezmienialne (`append-only`).
- **AC3:** Wejście do skrzynki z nawigacji panelu administratora (`/admin/messages`, desktop i mobile) oraz z dzwonka powiadomień.
- **AC4 (Układ skrzynki — 📝 2026-10-26):** Jeden nagłówek strony (bez powtórzonego nagłówka skrzynki); przy wyszukiwarce wątków przycisk „Odśwież wiadomości” i przełącznik „Tylko do odpowiedzi” z licznikiem.
- **AC5 (Kto pisze — 📝 2026-10-26):** Wątek to para podopieczny + bliski; przy wątku, w nagłówku rozmowy i w dymkach widać rolę bliskiego z kontraktu („Opiekun prawny”, „Członek rodziny”, „główny kontakt”) i identyfikator konta. Brak powiązania to „Brak danych o roli bliskiego”.
- **AC6 (Odświeżanie — 📝 2026-10-26):** Odświeżanie co 30 s jest ciche, dociąga tylko wiadomości nowsze niż ostatnia (`?since=`) i nie zmienia wybranego wątku. Na ekranie dotykowym Enter tworzy nową linię, a odpowiedź wysyła przycisk.

#### [SC-NUR-08] Redukcja kliknięć: szybki obchód, paleta poleceń, agenda dyżuru
🔗 **Kontrakt:** `NUR-BOARD`, `NUR-AGENDA`, `REPORT-APPROVAL` · **WO:** [`NUR-CLICK-REDUCTION`](workorders/NUR-CLICK-REDUCTION.md); commit `NUR-STAFF-WORKFLOW-AGENDA` · **Status:** ✅ 📝

**User story:** Jako Pielęgniarka na dyżurze, chcę dotrzeć do notatki konkretnego pensjonariusza w dwóch kliknięciach i zatwierdzać raporty seriami, aby dokumentacja nie zjadała czasu opieki.

**Kryteria akceptacji:**
- **AC1:** Tryb szybkiego obchodu: duże kafelki z bezpośrednim przejściem do notatki, filtry tokenowe.
- **AC2:** Paleta poleceń (Cmd/Ctrl+K) — wyszukanie pensjonariusza i start dyktowania w < 2 s.
- **AC3:** Masowe zatwierdzanie raportów (do 10 naraz) — każdy raport nadal przechodzi `REPORT-APPROVAL`.
- **AC4:** Widok „Agenda na dziś" z porami dnia i edycją.
- **AC5:** Wycofanie przycisku „Stan stabilny” z widoku obchodu dyżuru (zgodnie z regułą zakazu fabrykowania danych w fallbackach). Kafelek pensjonariusza eksponuje bezpośredni start dyktowania notatki oraz wskaźnik liczby notatek w bieżącej zmianie personelu (domyślny cykl dwóch 12-godzinnych zmian w strefie `Europe/Warsaw`: dzienna 07:00–19:00, nocna 19:00–07:00). Raport końcowy przy braku indywidualnych notatek transparentnie informuje o braku zarejestrowanych zdarzeń.

#### [SC-NUR-09] Strażnik kompletności raportu przed publikacją
🔗 **Kontrakt:** `REPORT-AI-FEEDBACK`, `REPORT-APPROVAL`, `MDR-VOCABULARY` · **WO:** [`NUR-REPORT-COMPLETENESS-GATE`](workorders/NUR-REPORT-COMPLETENESS-GATE.md) · **Status:** ✅ 📝 — zrealizowane w `completeness-gate.ts`, `ReportCard.tsx`, testy w `completeness_gate.test.ts` oraz E2E w `staff-portal.spec.ts`

**User story:** Jako Pielęgniarka, chcę dostać podpowiedź, że raport nie odpowiada na typowe pytania rodziny (posiłki, nastrój, aktywność, sen), zanim go zatwierdzę, aby rodzina nie dzwoniła z dopytaniem.

**Kryteria akceptacji:**
- **AC1:** Analiza strumienia behawioralnego pod kątem czterech wymiarów troski rodziny (posiłki, nastrój, aktywność, sen).
- **AC2:** Brakujący wymiar = podpowiedź dla personelu, nie blokada i nie dopisanie treści przez model.
- **AC3:** Personel zachowuje 1-kliknięciową autonomię publikacji raportu niezależnie od wyniku kompletności.

#### [SC-NUR-10] Kontrolowany podgląd PESEL (step-up) — 🚫 Wycofane
🔗 **Kontrakt:** `SEC-PESEL-HASH` · **WO:** [`SEC-PESEL-STEP-UP`](workorders/SEC-PESEL-STEP-UP.md) · **Status:** 🚫 Wycofane (zastąpione przez `SEC-PESEL-HASH`, ADR-008, PR #39)

**User story:** Jako uprawniony pracownik (`nurse`, `org_admin`), chcę jednorazowo odsłonić PESEL podopiecznego po ponownym podaniu hasła i wskazaniu powodu, aby obsłużyć sprawy urzędowe (np. NFZ) bez trzymania PESEL-u na wierzchu.

**Kryteria akceptacji:**
- **AC1:** PESEL domyślnie zamaskowany.
- **AC2:** Odsłonięcie wymaga hasła i powodu; błędne hasło → `AUTH_FAILURE` w logu.
- **AC3:** Odsłonięcie na maks. 30 s, wyłącznie w pamięci stanu.
- **AC4:** Każda próba w `audit_logs` z powodem i ID podopiecznego, bez numeru PESEL.

> ⚖️ **Rozstrzygnięcie:** Wycofane w PR #39 (`SEC-PESEL-HASH`, ADR-008). Zgodnie z nadrzędną regułą `AGENTS.md` (*„PESEL wyłącznie jako `pesel_hash`."*) oraz kontraktem `SEC-PESEL-HASH`, w bazie danych nie ma kolumny z wartością jawną ani odwracalną (`pesel_encrypted` i moduł kryptograficzny zostały usunięte z bazy i kodu). Podgląd wartości PESEL nie jest wspierany.

#### [SC-NUR-11] Powiadomienia o nieodpowiedzianych wiadomościach i odpowiedź głosowa Kierownika Placówki (`org_admin`)
🔗 **Kontrakt:** `FAM-MESSAGES`, `INFRA-GROQ-TRANSCRIPTION` · **WO:** [`NUR-UNANSWERED-MESSAGES`](workorders/NUR-UNANSWERED-MESSAGES.md) · **Status:** ✅ 📝

**User story:** Jako Kierownik / Administrator Placówki (`org_admin`), chcę widzieć w panelu administracyjnym informację o oczekujących, nieodpowiedzianych wiadomościach od rodzin podopiecznych oraz móc odpowiedzieć na nie głosowo w `/admin/messages`, aby sprawnie zamykać pętlę komunikacji z bliskimi seniora.

**Kryteria akceptacji:**
- **AC1 (Wskaźnik nieodpowiedzianych wiadomości dla `org_admin`):** W menu bocznym administratora (`/admin/messages`) oraz w dzwonku powiadomień widoczny jest licznik wątków, w których ostatnia wiadomość pochodzi od rodziny i oczekuje na odpowiedź placówki.
- **AC2 (Wyłączność dostępu `org_admin` po stronie placówki):** Dostęp do odczytu i odpowiadania na `family_messages` po stronie placówki posiada wyłącznie rola `org_admin`. Rola `nurse` (Personel opiekuńczy / Wsparcie) nie ma dostępu do wiadomości od rodzin ani na pulpicie `/staff`, ani w RLS/API.
- **AC3 (Szybka odpowiedź głosowa):** W oknie konwersacji (`StaffMessagesInbox` w `/admin/messages`), obok pola tekstowego odpowiedzi, znajduje się przycisk dyktowania (ikona mikrofonu). Kierownik placówki może podyktować odpowiedź, która jest transkrybowana (z możliwością edycji) i wysyłana do rodziny.
- **AC4 (Automatyczne wygaszenie wskaźnika):** Wysłanie odpowiedzi przez `org_admin` automatycznie oznacza wątek jako obsłużony i zdejmuje wskaźnik oczekującej wiadomości.
- **AC5 (Ochrona danych i granica MDR):** Wiadomości i odpowiedzi podlegają ścisłej izolacji placówki w RLS (`organization_id`) oraz zasadzie niemutowalności (`append-only` w `family_messages`). Interfejs i transkrypcja rygorystycznie przestrzegają zakazu używania słowa „pacjent” (wyłącznie pensjonariusz / podopieczny).

#### [SC-NUR-12] Głosowe przekazanie zmiany
🔗 **Kontrakt:** `NUR-SHIFT-CONFIG`, `NUR-SHIFT-LEAD`, `NUR-SHIFT-CLOSURE` (proponowane nowe: `NUR-HANDOVER-VOICE`, `NUR-HANDOVER-ENTITY-SUGGEST`; wdraża: `VOICE-ZERO-GUESSING`, `INFRA-GROQ-DEMO-INTERIM`, `MDR-NO-INTERPRETATION`) · **ADR:** ADR-021 · **Status:** 📝 PROPOZYCJA

**User story:** Jako Członek Personelu opiekuńczego kończący zmianę, chcę nagrać przekazanie zmiany głosem, w swoim języku, i dostać z niego uporządkowany raport przekazania z propozycjami zadań, aby następna zmiana w kilka minut wiedziała, co się działo i co jest do zrobienia, bez pisania notatek.

**Scenariusze:**
- **Przypadek 1 (Sprawa podopiecznego):** Opiekunka wybiera na liście panią Marię i mówi po ukraińsku: „Pani Maria w nocy dwa razy wstawała, rano zmierzyć temperaturę.”
  *Then:* Odcinek trafia do pola „Sprawy podopiecznych” pani Marii (po `resident_id` z UI), a model proponuje zadanie „Zmierzyć temperaturę” z cytatem i terminem „rano”.
- **Przypadek 2 (Sprawa placówki):** W odcinku „Placówka”: „Nie działa winda, zgłoszone do administracji.”
  *Then:* Wpis trafia do „Spraw placówki”; zadanie ogólne bez podopiecznego tylko po akceptacji.
- **Przypadek 3 (Imię innej osoby w odcinku):** W odcinku pani Marii pada imię pana Jana.
  *Then:* Treść zostaje przy pani Marii; model nie przenosi jej do pana Jana i nie tworzy dla niego wpisu.
- **Przypadek 3a (Nagranie ogólne):** Opiekun mówi „W pokoju 12, łóżko B, odmówiła kolacji”.
  *Then:* Serwer przypisuje fragment zgodnie z `SC-NUR-18`. Brak jednoznacznego dopasowania pozostawia fragment do wyjaśnienia.

**Kryteria akceptacji:**
- **AC1 (Konfiguracja zmian):** Kierownik definiuje 2 albo 3 zmiany na dobę (godziny od–do, strefa `Europe/Warsaw`); zmiana nocna przechodzi przez północ.
- **AC1a (Grafik i kierownik zmiany — 📝 2026-10-30):** Kierownik placówki układa grafik: kto z personelu opiekuńczego pracuje na danej zmianie i kto jest **kierownikiem zmiany** (jeden na zmianę). Kierownik zmiany to osoba z rolą `nurse` z dodatkowymi uprawnieniami **wyłącznie na swojej zmianie** (akceptacja planu, wydruk, potwierdzanie wykonania — `SC-NUR-13`, `SC-NUR-15`, `SC-NUR-16`); poza nią działa jak zwykły personel. Decyzja Michała 2026-10-30 (wariant B).
- **AC2 (Źródła przekazania):** Szkic przekazania korzysta z fragmentów przypisanych do podopiecznego albo placówki według `SC-NUR-18`. Fragment wymagający wyjaśnienia pozostaje w kolejce. Brak rozpoznania autora jest jawny. Zatwierdzenie kończy obieg danej wersji przekazania (`SC-NUR-20`).
- **AC2a (Maskowanie przed modelem):** Nazwiska, numery pokoi i łóżek są maskowane w transkrypcie przed wysłaniem do modelu.
- **AC3 (Języki):** Nagranie po polsku, angielsku lub ukraińsku; raport przekazania zawsze po polsku, z cytatem w języku oryginału przy każdej propozycji zadania.
- **AC4 (Stały szablon):** Pola: sprawy per podopieczny, sprawy placówki, osoby wymagające uwagi, ważne zdarzenia, zadania. Treść tylko z nagrania; puste pole to „Brak informacji w nagraniu”, nigdy treść dopisana przez model.
- **AC5 („Wymaga uwagi” z zadań, nie z oceny modelu):** Znacznik włącza się automatycznie, gdy podopieczny ma otwarte zaakceptowane zadanie (`TODO`), i gaśnie, gdy otwartych zadań już nie ma. Propozycja AI (`PROPOSED`) go nie włącza. Osoba przekazująca może włączyć znacznik ręcznie i tylko ona go zdejmuje. Model nigdy nie zaznacza podopiecznego sam.
- **AC6 (Przegląd i zatwierdzenie):** Kierownik placówki albo właściwej zmiany przegląda i zatwierdza wewnętrzne przekazanie. Następna zmiana korzysta z listy zadań w dyżurce albo z wydruku zatwierdzonego planu.
- **AC7 (Jedna ścieżka, dane syntetyczne):** Kod przekazania jest identyczny dla każdej organizacji — bez rozgałęzień „demo”. Dostawca modelu wynika z konfiguracji. Do czasu DPA z Groq na przetwarzanie tekstu albo przełączenia na model w UE w systemie są wyłącznie dane syntetyczne (procedura, ADR-015/ADR-021).
- **AC8 (Audyt i logi):** Zatwierdzenie przekazania i aneksu zapisuje wpisy w `audit_logs`; w logach serwera brak treści nagrań i imion (`SEC-NO-PII-LOGS`).

#### [SC-NUR-13] Moduł zadań zmiany: plan, akceptacja kierownika zmiany, rozliczenie
🔗 **Kontrakt:** `NUR-TASKS`, `NUR-SHIFT-LEAD`, `NUR-SHIFT-CLOSURE` (proponowany nowy: `NUR-TASKS-AI-PROPOSAL`) · **ADR:** ADR-021 (uzupełnienie 2026-10-30) · **Status:** 📝 PROPOZYCJA

> ℹ️ Zakres zaktualizowany decyzjami Michała z 2026-10-30: najpierw konfiguracja zmian (`SC-NUR-12/AC1`), kierownik zmiany jako lider w grafiku (wariant B), wydruk planu (`SC-NUR-15`), rozliczenie z notatek głosowych (`SC-NUR-16`), zadania standardowe z planu opieki (`SC-ADM-23`). Personel korzysta z listy zadań w dyżurce albo z wydruku, a kierownik zatwierdza plan.

**User story:** Jako kierownik zmiany chcę przed zmianą zobaczyć wszystkie zadania tej zmiany — z przekazania, standardowe z planu opieki, przeniesione z poprzedniej zmiany i dodane ręcznie — zaakceptować plan, wydrukować go dla opiekunek, a po zmianie rozliczyć, co zostało zrobione, aby nic nie ginęło między zmianami, a opiekunki nie musiały obsługiwać systemu.

**Cykl zmiany:** przegląd zadań → akceptacja planu → wydruk (`SC-NUR-15`) → praca z listą w dyżurce lub wydrukiem → notatki głosowe „co zostało wykonane” → podpowiedzi „wykonane?” (`SC-NUR-16`) → kierownik zmiany rozlicza każde zadanie: **wykonane**, **anulowane z powodem** albo **przechodzi na kolejną zmianę** → plan kolejnej zmiany.

**Kryteria akceptacji:**
- **AC1 (Model zadania):** Zadanie ma: treść, opcjonalnie podopiecznego (brak = zadanie placówki), zmianę (obowiązkowo) i opcjonalnie osobę, termin (godzina w ramach zmiany, opcjonalnie), **źródło**, status `PROPOSED` / `TODO` / `DONE` / `CANCELLED`, a przy anulowaniu — powód.
- **AC2 (Źródło widoczne przy każdym zadaniu):** Rodzaje źródła: **z przekazania zmiany** (`HANDOVER`, z cytatem z nagrania), **standardowe** (`CARE_PLAN`, z planu opieki podopiecznego — `SC-ADM-23`), **ręczne** (`MANUAL`) i **przeniesione z poprzedniej zmiany** (znacznik niezależny od źródła). Oznaczenie słowne i ikoną, bez koloru niosącego ocenę — na ekranie i na wydruku.
- **AC3 (Propozycje AI):** Zadanie z modelu ma status `PROPOSED` i obowiązkowy cytat źródłowy; staje się `TODO` dopiero po akceptacji kierownika zmiany, który może je poprawić albo odrzucić. Model nie tworzy zadań, których nie ma w nagraniu.
- **AC4 (Akceptacja planu):** Kierownik zmiany akceptuje plan swojej zmiany (kto, kiedy); dopiero zaakceptowany plan można wydrukować jako obowiązujący. Zmiany po akceptacji wymagają ponownej akceptacji i nowego wydruku.
- **AC5 (Rozliczenie — trzy ścieżki):** Każde zadanie zmiany kończy się jednym z: **Wykonane** (kierownik używa przycisku „Oznacz jako wykonane”, zapis obejmuje aktora i czas), **Anulowane** (obowiązkowy powód, np. „podopieczny w szpitalu”, „zadanie nieaktualne”), **Przechodzi na kolejną zmianę** (domyślne dla nierozliczonych — nic nie znika). Każda zmiana statusu w `audit_logs`.
- **AC6 (Sortowanie i grupowanie):** Lista zadań grupowana **per pokój** albo **per podopieczny** (wybór użytkownika, zapamiętany), w grupie sortowana po godzinie; zadania placówki w osobnej grupie „Placówka”. Ten sam układ na ekranie i na wydruku.
- **AC7 (Uprawnienia — wariant B):** Kierownik zmiany (`nurse` wyznaczony w grafiku) akceptuje, drukuje i rozlicza **tylko zadania swojej zmiany**; personel opiekuńczy widzi zadania swojej zmiany i może dodawać propozycje do akceptacji. Kierownik właściwej zmiany lub placówki może dodać zadanie ręczne dla podopiecznego albo placówki i przypisać je do osoby z grafiku docelowej zmiany.
- **AC8 (Widoki):** `/staff/agenda` — zadania bieżącej zmiany obok planu dnia z wyraźnym rozróżnieniem; sekcja na karcie podopiecznego (`SC-ADM-21`).
- **AC8a (Plan w dyżurce — 📝 PROPOZYCJA):** Domyślna tabela pokazuje całą listę zadań danej zmiany, wraz z przypisaniami, zadaniami wspólnymi i statusami. Filtr „Moje zadania” pokazuje tylko zadania przypisane zalogowanej osobie. Dostępne są też grupowanie według pokoju lub podopiecznego i widok na karcie podopiecznego. Kierownik może poprawić propozycję i przypisać pracownika z grafiku danej zmiany. Puste przypisanie oznacza zadanie wspólne. Wszystkie widoki korzystają z tych samych zadań.
- **AC8b (Panel kierownika placówki):** Pozycja „Zadania zmiany” obok „Zmiany i grafik” otwiera `/admin/shifts/tasks` pod flagą `module_shift_tasks`. Domyślna tabela pokazuje bieżącą zmianę, a kierownik może wybrać dzień i zmianę. W formularzu dzień i zmiana pochodzą z listy, treść jest wymagana, a podopieczny i wykonawca są niezależnymi wyborami. Domyślne wartości to „Placówka” i „Każdy na zmianie”. Puste przypisanie tworzy jedno zadanie wspólne, a wybór osoby z grafiku pokazuje zadanie również w jej „Moich zadaniach”. Przy wejściu z karty podopiecznego formularz uzupełnia podopiecznego.
- **AC9 (Granica bliskich i MDR):** Zadania tylko dla personelu (RLS i `MATRIX`), nigdy dla `family` ani `legal_guardian`, osobna tabela (nie `agenda_items`). Zadania są poleceniami personelu i planu opieki ustalonego przez placówkę, nie zaleceniami systemu — model nie proponuje dawek, leków ani działań, których nie wypowiedziała osoba przekazująca.

#### [SC-NUR-15] Wydruk planu pracy zmiany
🔗 **Kontrakt:** `NUR-SHIFT-PLAN-PRINT`, `NUR-SHIFT-CLOSURE` · **ADR:** ADR-021 (uzupełnienie 2026-10-30) · **Status:** 📝 PROPOZYCJA

**User story:** Jako kierownik zmiany chcę wydrukować zaakceptowany plan pracy zmiany, pogrupowany per pokój albo per podopieczny, aby opiekunki pracowały z kartką, bez obsługi komputera.

**Kryteria akceptacji:**
- **AC1 (Format):** Czytelny wydruk A4 bez tła i elementów nawigacji. Nagłówek zawiera nazwę placówki, datę planu, nazwę i godziny zmiany, datę i godzinę wydruku oraz zatwierdzoną wersję planu. Kierownik zmiany może podpisać wydruk w pustym polu przewidzianym w stopce. Każda zmiana planu, w tym przypisania, wymaga ponownej akceptacji przed wydrukiem.
- **AC2 (Treść):** Grupy per pokój albo per podopieczny (jak `SC-NUR-13/AC6`); przy każdym zadaniu: pole ☐ do odhaczenia długopisem, godzina, treść, rodzaj źródła (słownie: „z przekazania”, „standardowe”, „przeniesione”, „ręczne”), osoba (jeśli przypisana). Na dole miejsce na podpis kierownika zmiany.
- **AC3 (Minimalizacja danych):** Na wydruku imię, nazwisko i pokój podopiecznego oraz treść zadania — bez PESEL, bez danych kontaktowych, bez innych danych z karty. Wydruk zawiera dopisek „Dokument wewnętrzny placówki — nie przekazywać osobom trzecim”.
- **AC4 (Ślad):** Każdy wydruk zapisuje w `audit_logs` kto, kiedy i którą wersję planu wydrukował (bez treści planu).
- **AC5 (Dostęp):** Wydruk dostępny dla kierownika zmiany (swojej zmiany) i kierownika placówki.

#### [SC-NUR-16] Rozliczenie zadań zmiany z notatek głosowych
🔗 **Kontrakt:** `NUR-TASKS-VOICE-COMPLETION`, `VOICE-ZERO-GUESSING`, `VOICE-RETENTION`, `SEC-MFA-STAFF` · **ADR:** ADR-021 (uzupełnienie 2026-10-30) · **Status:** 📝 PROPOZYCJA

**User story:** Jako kierownik zmiany chcę, żeby system po zmianie zestawił notatki głosowe personelu („co zostało wykonane”) z otwartymi zadaniami i podsunął, które wyglądają na wykonane, aby rozliczenie zmiany zajęło kilka minut, a opiekunki tylko mówiły, zamiast klikać.

**Kryteria akceptacji:**
- **AC1 (Źródło):** Fragmenty notatek z danej zmiany przypisane według `SC-NUR-18` są dopasowywane wyłącznie do otwartych zadań tej zmiany i tego samego podopiecznego albo placówki.
- **AC2 (Podpowiedź i decyzja):** Kierownik placówki albo właściwej zmiany z aktywnym drugim składnikiem uwierzytelniania widzi zredagowany cytat, czas i metodę ustalenia autora. Decyzja kierownika zapisuje rozliczenie przez `settle_shift_task` i metadane audytu w jednej transakcji. Rozliczenie pojawia się w przekazaniu; kierownik może też rozliczyć zadanie ręcznie z wiersza tabeli.
- **AC3 (Brak dopasowania):** Brak wzmianki, wiele zgodnych zadań, warunek, przyszłe polecenie i konflikt pozostawiają zadanie do ręcznego rozliczenia (`SC-NUR-13/AC5`).
- **AC4 (Negacja lub odmowa):** Podpowiedź przypisuje rodzaj wzmianki i pokazuje cytat. Kierownik może przenieść zadanie, anulować je z powodem albo odrzucić podpowiedź i rozliczyć je ręcznie.
- **AC5 (Granice danych):** Obowiązuje redakcja potoku głosowego i serwerowa weryfikacja tożsamości. Cytat wygasa ze źródłem, a w audycie pozostają metadane decyzji. Próby wykorzystują dane syntetyczne (ADR-015, ADR-021).

#### [SC-NUR-14] Raport dobowy dla bliskich z jawnym komunikatem o obchodzie
🔗 **Kontrakt:** `REPORT-APPROVAL`, `NTF-REPORT-READY`; proponowany nowy: `REPORT-ROUNDS-NOTICE` · **ADR:** ADR-021 · **Status:** 📝 PROPOZYCJA

**User story:** Jako bliski podopiecznego, chcę dostawać raz dziennie jeden raport zatwierdzony przez personel, a w dniu bez notatek uczciwą informację, że obchód się odbył i notatek nie było, aby wiedzieć, co jest faktem, a czego placówka nie odnotowała.

**Kryteria akceptacji:**
- **AC1 (Raz na dobę):** Notatki ze wszystkich zmian doby składają się na jeden szkic `daily_reports`; personel publikuje każdy raport osobno, bez publikacji hurtowej przy zamknięciu zmiany.
- **AC2 (Komunikat o obchodzie):** Gdy w dobie nie było notatki, a personel potwierdził obchód, bliscy widzą: „Personel potwierdził obchód. Brak notatek z tego dnia.” Bez opisu nastroju, posiłków ani samopoczucia.
- **AC3 (Koniec gotowego tekstu):** Tekst „Stan stabilny, podopieczny spokojny, bez uwag.” (`bulk-reports.ts`, `StaffBoardClient.tsx`) zostaje usunięty z raportów i obchodu.
- **AC4 (Nieobecność):** Podopieczny ze statusem nieobecności (szpital, przepustka) nie dostaje komunikatu o obchodzie.
- **AC5 (Jedno powiadomienie):** Najwyżej jedno powiadomienie `F1` na dobę na bliskiego.

#### [SC-NUR-17] Notatki na urządzeniu przypiętym do fartucha i zrzut w stacji dokującej
🔗 **Kontrakt:** `VOICE-DEVICE-INGEST`, `VOICE-DEVICE-SECURITY` (AC1), `VOICE-DEVICE-FIRMWARE-UPDATE` (AC11); wdraża: `VOICE-RETENTION`, `VOICE-ZERO-GUESSING` · **ADR:** ADR-022 · **Status:** 📝 PROPOZYCJA

**User story:** Jako opiekunka chcę nacisnąć przycisk na urządzeniu przypiętym do fartucha, powiedzieć notatkę i puścić, a po zmianie odłożyć urządzenie do stacji, aby nie obsługiwać telefonu ani ekranu.

**Kryteria akceptacji:**
- **AC1 (Nagranie bez sieci):** Wciśnij, powiedz, puść. Nagranie zapisuje się w zaszyfrowanej pamięci urządzenia z czasem nagrania (`recorded_at`) i identyfikatorem urządzenia, także bez sieci.
- **AC2 (Ekran stanu):** Ekran pokazuje wyłącznie stan: nagrywanie z czasem i poziomem dźwięku, „Zapisano”, liczbę notatek czekających na wysłanie, baterię, wysyłanie w stacji, ostrzeżenia (słaba bateria, pełna pamięć) i usterki z kodem. Ekran gaśnie po 15 s. Urządzenie nie wyświetla ani nie odtwarza treści nagrań ani nazwisk. Czerwień tylko dla usterki urządzenia.
- **AC3 (Zrzut w stacji):** Po odłożeniu do stacji (wykryte ładowanie) urządzenie wysyła nagrania. Endpoint uwierzytelnia token urządzenia i wydaje podpisany adres zapisu w Storage (UE). Urządzenie kasuje nagranie dopiero po potwierdzeniu przyjęcia.
- **AC4 (Idempotencja):** Ponowna wysyłka tego samego nagrania nie tworzy drugiego wpisu.
- **AC5 (Autor z przedstawienia):** Sesja zaczyna się po opróżnieniu urządzenia w stacji, po geście „Nowa osoba” albo po 3 godzinach bezczynności. Serwer dopasowuje przedstawienie z pierwszej notatki do personelu placówki. Wynik jest deklaracją autora sesji. Późniejsze dotarcie pierwszej notatki uzupełnia deklarację i zachowuje ręczne korekty. Brak lub niejednoznaczność przedstawienia trafia do kolejki z oznaczeniem „Autor nieustalony”. Kierownik może skorygować autora fragmentu, gdy urządzenia użyła inna osoba (`SC-NUR-18`).
- **AC6 (Bez podopiecznego w żądaniu):** Żądanie z urządzenia przekazuje nagranie bez `resident_id`. Serwer rozstrzyga zakres fragmentów według `SC-NUR-18`.
- **AC7 (Czas niepewny):** Gdy `recorded_at` jest w przyszłości albo wcześniejszy niż ostatnia synchronizacja zegara minus doba, nagranie dostaje oznaczenie „czas niepewny”, a kierownik zmiany przypisuje je do zmiany ręcznie.
- **AC8 (Unieważnione urządzenie):** Urządzenie z unieważnionym tokenem dostaje odmowę, a nagrania zostają zaszyfrowane na urządzeniu.
- **AC9 (Restart nie kasuje notatek):** Restart, wyłączenie ani rozładowanie nie usuwa zapisanych notatek. Nagranie trafia do zaszyfrowanej pamięci w trakcie mówienia, a po starcie urządzenie odtwarza kolejkę i licznik z tej pamięci. Nagranie przerwane restartem zostaje do miejsca przerwania.
- **AC10 (Przypadkowe kliknięcie):** Pojedyncze kliknięcie przycisku zasilania nie restartuje urządzenia, tylko wybudza ekran (M5PM1 `SINGLE_RST_DIS`, ustawiane przy każdym starcie).
- **AC11 (Aktualizacje, 📝 PROPOZYCJA, decyzja Michała z 2026-11-26):** Urządzenie w stacji instaluje aktualizacje oprogramowania przez Wi-Fi z Silver Care, bez udziału opiekunki i tylko wtedy, gdy są podpisane przez Silver Care. Nieudana aktualizacja wraca do poprzedniej wersji, a notatki na urządzeniu zostają. Placówka nie może wstrzymać aktualizacji bezpieczeństwa; wydanie wstrzymuje wyłącznie Silver Care (decyzja Michała z 2026-12-04, CRA). REQ: `VOICE-DEVICE-FIRMWARE-UPDATE`. Szczegóły: [VOICE_DEVICES_STATION_REQUIREMENTS.md](architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md), sekcja 3.7.

#### [SC-NUR-18] Przypisanie fragmentów i kolejka wyjątków
🔗 **Kontrakt:** `VOICE-RESIDENT-ASSIGN`, `VOICE-ZERO-GUESSING` · **ADR:** ADR-006, ADR-022 · **Status:** 📝 PROPOZYCJA

**User story:** Jako kierownik placówki albo właściwej zmiany chcę ustalić autora, zakres i czas fragmentu oraz podzielić materiał dotyczący wielu spraw, aby wykorzystać rozstrzygnięte części nagrań z webu i dyktafonu.

**Kryteria akceptacji:**
- **AC1 (Fragment źródłowy):** Każdy fragment ma pozycję w pliku, czas nagrania i przypisaną zmianę albo status do wyjaśnienia. Jeden plik może zawierać sprawy kilku podopiecznych i placówki. Fragment dotyczący wielu spraw można rozdzielić albo przekazać do wyjaśnienia.
- **AC2 (Dopasowanie):** Serwer porównuje dostępne wskazówki z rejestrem własnej placówki. Jedno spójne dopasowanie przypisuje podopiecznego na potrzeby szkicu. Jawnie ogólna sprawa otrzymuje zakres „Placówka”. Brak, konflikt lub wiele dopasowań trafiają do kolejki. Model raportowy otrzymuje wyłącznie zredagowaną treść.
- **AC3 (Wyjaśnienie):** Kierownik tej zmiany albo kierownik placówki może potwierdzić lub zmienić przypisanie podopiecznego, oznaczyć sprawę placówki albo wybrać „Nie do przypisania”. Może też skorygować autora wybranego fragmentu. Kolejka udostępnia wyłącznie materiał potrzebny do decyzji w zakresie uprawnień kierownika.
- **AC4 (Nie do przypisania):** Fragment pozostaje w chronionym materiale źródłowym do upływu retencji i jest pomijany przy generowaniu raportów oraz zadań.
- **AC5 (Autor):** Widać, czy autor pochodzi z sesji webowej, deklaracji na urządzeniu, ręcznej korekty, czy pozostaje nieustalony. Autor zgłoszenia i osoba, która wykonała zadanie, mają odrębne znaczenie.
- **AC6 (Audyt):** Przypisanie i korekta zapisują identyfikator fragmentu, metodę, czas oraz identyfikatory poprzedniego i nowego przypisania. Ręczna korekta zapisuje osobę podejmującą decyzję. Rejestr ma historię zdarzeń i nie zawiera transkryptu.
- **AC7 (Wspólny potok):** Fragment o ustalonym zakresie zasila właściwe szkice po redakcji. Wyjaśnienie jednego fragmentu nie blokuje pozostałych poprawnie przypisanych fragmentów tego pliku. Zasady dostępu do raportów i materiału źródłowego obowiązują niezależnie.

- **AC8 (Korekta czasu):** Kierownik podaje zweryfikowany początek fragmentu z podstawą decyzji albo ustala wyłącznie zmianę i jej datę. W drugim przypadku fragment pozostaje wyjątkiem czasowym i trafia do kierownika wskazanej zmiany. Serwer wyznacza zmianę nocną według daty jej rozpoczęcia. Waliduje przesunięcie UTC, rozróżnia powtórzoną godzinę jesienią i odrzuca czas nieistniejący oraz niespójny z przyjęciem pliku. Źródłowy czas, stan zegara, przyjęcie, zweryfikowany początek i czas opisywanego zdarzenia pozostają odrębne.
- **AC9 (Uprawnienia):** Kierownik placówki rozpatruje wyjątek bez zmiany i przenosi go między zmianami. Kierownik zmiany rozpatruje tylko wyjątki ze swojej zmiany. Aplikacja i baza sprawdzają placówkę, rolę, moduł głosowy oraz drugi składnik uwierzytelniania.
- **AC10 (Podział i historia):** Części przechowują identyfikator rodzica, granice w oryginalnym nagraniu oraz jego retencję. Wydzielony materiał podlega prywatnej transkrypcji i redakcji, a rozstrzygnięte części wznawiają obieg niezależnie. Podział wyłącza rodzica z projekcji. Ponowienie zwraca ten sam wynik, a zmiana wersji kolejki wymaga odświeżenia. Rejestr „Zmiany i nagrania” pokazuje korektę i podział z identyfikatorami, czasami, granicami oraz osobą podejmującą decyzję bez treści transkryptu.

#### [SC-NUR-19] Nagranie ogólne w webie
🔗 **Kontrakt:** `VOICE-ZERO-GUESSING`, `VOICE-RESIDENT-ASSIGN`, `VOICE-OFFLINE` · **Status:** 📝 PROPOZYCJA

**User story:** Jako członek personelu chcę rozpocząć nagranie ogólne bez wybierania podopiecznego, aby dyktować w trakcie zmiany tak samo jak na dyktafonie.

**Kryteria akceptacji:**
- **AC1 (Dwa tryby):** „Nagranie ogólne” zaczyna się bez wyboru osoby. „Nagranie o podopiecznym” zachowuje przebieg `SC-NUR-02`.
- **AC2 (Autor i zakres):** Autor pochodzi z uwierzytelnionej sesji. Nagranie ogólne ma zakres nieustalony do etapu przypisania fragmentów według `SC-NUR-18`.
- **AC3 (Synchronizacja):** Nagranie przesłane ponownie po utracie łączności zachowuje to samo źródło i nie powiela fragmentów, raportów ani propozycji zadań.

#### [SC-NUR-20] Zamknięcie zmiany i przekazanie zadań
🔗 **Kontrakt:** `NUR-SHIFT-CLOSURE`, `NUR-TASKS`, `NUR-SHIFT-PLAN-PRINT` · **ADR:** ADR-021, ADR-022, ADR-023 · **Status:** 📝 PROPOZYCJA

**User story:** Jako kierownik zmiany chcę w jednym miejscu przejrzeć wyjątki, rozliczyć zadania i przekazać następnej zmianie zatwierdzony plan, aby personel mógł kontynuować pracę i odtworzyć podjęte decyzje.

**Kryteria akceptacji:**
- **AC1 (Jeden przebieg):** Kierownik tej zmiany lub kierownik placówki przechodzi od wyjątków przypisań do przeglądu zdarzeń, szkicu przekazania i propozycji zadań. Widzi dopuszczone fakty z webu i dyktafonu, odnośniki do źródeł i jawny brak autora. Nierozstrzygnięte fragmenty pozostają w kolejce wyjątków. Zatwierdzenie przez kierownika kończy obieg wersji.
- **AC2 (Plan następnej zmiany):** Z istniejącej listy zadań powstaje plan ogólny i widoki według podopiecznego lub pracownika. Uprawniony kierownik aktualizuje przypisania, zatwierdza plan i drukuje jego wersję. W dyżurce personel widzi domyślną tabelę ze wszystkimi zadaniami zmiany, przypisaniami i statusami. Filtr „Moje zadania” pokazuje wyłącznie przypisania zalogowanej osoby. Lista jest dostępna od początku nowej zmiany. Zatwierdzenie i wydruk planu są dostępne bez audio według reguł uprawnień i wersji.
- **AC3 (Zgłoszenie i rozliczenie):** Głosowe zgłoszenie wykonania daje podpowiedź dla kierownika. Kierownik rozlicza zadanie na podstawie podpowiedzi albo oznacza je ręcznie jako wykonane z wiersza tabeli. Każda ścieżka rozlicza zadanie samodzielnie przez ten sam mechanizm. Rozliczenie jest widoczne w przekazaniu. Przeniesionego oryginału nie można rozliczyć ponownie. Otwarte sprawy przechodzą do następnej zmiany, a anulowanie wymaga powodu.
- **AC4 (Niekompletne dane):** COMPLETE wymaga niezależnie zapisanego wykazu źródeł z rejestru wysyłki oraz potwierdzenia ich przyjęcia i przetworzenia fragmentów właściwego dyżuru. Bez wykazu stosuje się UNKNOWN, a przy znanym braku PARTIAL. Kierownik może zatwierdzić oba stany z powodem. Spóźniony materiał lub nowe otwarte zadanie tworzy propozycję osobno zatwierdzanego aneksu powiązanego z wcześniejszą wersją. Zatwierdzenie aneksu przenosi otwarte zadania do następnej zmiany. Historia wersji pozostaje dostępna.
- **AC5 (Raporty):** Przekazanie i zapis incydentów są wewnętrzne. Raport rodzinny pozostaje osobnym szkicem dotyczącym jednego podopiecznego i ma własne zatwierdzenie oraz publikację.
- **AC6 (Audyt):** Można ustalić źródło zgłoszenia, czas nagrania i przyjęcia materiału, korekty przypisania, ręczne dodanie i rozliczenie zadania, zmianę przypisania, przeniesienie, zatwierdzenie przekazania, aneksu i planu oraz wydruk konkretnej wersji. Kierownik placówki otwiera zakładkę „Rejestr audytowy”, wybiera zdarzenia zmian oraz zakres dat i może użyć istniejącego eksportu CSV lub JSON. Zakres obejmuje oba dni w strefie placówki. Wpisy przechowują identyfikatory, znaczniki czasu, kody działań i wersje. Wpis zmiany statusu podaje metodę „Ręcznie z listy” lub „Potwierdzenie podpowiedzi głosowej” i identyfikator źródła głosowego bez treści nagrania. Metoda jest widoczna w historii i eksporcie. Kierownik zmiany widzi działania przypisane do jego przekazania w szczegółach właściwej zmiany.
- **AC7 (Granica i bufor):** Dyżur ustala się według zweryfikowanego początku fragmentu i grafiku placówki. Fragmenty z 18:58 i 19:02 jednego pliku są w różnych zmianach, także po wspólnym przyjęciu o 19:40. Dla nocnego dyżuru kluczem jest data jego rozpoczęcia. Nieustalony czas pozostaje wyjątkiem. Po korekcie obowiązuje zweryfikowany czas i gotowość materiału właściwego dyżuru. Po domyślnych 30 minutach od końca zmiany planista przygotowuje lub odświeża szkic. Wcześniejsza akceptacja z dostępnym materiałem jest możliwa. Ponowienie i opóźnienie są bezpieczne. Spóźniony fragment uzupełnia szkic lub tworzy propozycję aneksu, a upływ bufora nie potwierdza kompletności.

#### [SC-USR-01] Własny profil i bezpieczeństwo konta
🔗 **Kontrakt:** `SEC-SESSION`, `SEC-MFA-STAFF` · **WO:** [`NUR-PROFILE-SECURITY`](workorders/NUR-PROFILE-SECURITY.md) · **Status:** ✅ 📝

**User story:** Jako dowolny użytkownik (personel, admin, bliski), chcę mieć stronę profilu, na której zmienię hasło, wyloguję inne urządzenia i zobaczę stan MFA, aby samodzielnie dbać o bezpieczeństwo konta.

**Kryteria akceptacji:**
- **AC1:** Podgląd konta i roli z `app_metadata.role`.
- **AC2:** Zmiana hasła z weryfikacją bieżącego i polityką siły; zdarzenie w `audit_logs`.
- **AC3:** Wylogowanie z pozostałych urządzeń.
- **AC4:** Podgląd stanu MFA (TOTP).

### Wymagania niefunkcjonalne

#### [NFR-VOICE-01] Asynchroniczny potok notatek głosowych z kolejką
🔗 **Kontrakt:** `VOICE-ZERO-GUESSING`, `VOICE-OFFLINE`, `REPORT-APPROVAL` · **WO:** [`VOICE-ASYNC-PIPELINE`](workorders/VOICE-ASYNC-PIPELINE.md) · **Status:** ✅ 📝

**User story:** Jako Pielęgniarka, chcę, żeby wysłanie nagrania kończyło się natychmiast, a przetwarzanie działo się w tle z ponowieniami, aby nie czekać przy łóżku na model.

**Kryteria akceptacji:**
- **AC1:** `POST /api/voice/submit` zwraca 202 z `draft_id` w < 1,5 s.
- **AC2:** Statusy przetwarzania w `voice_draft_notes` (od `QUEUED` do `READY_FOR_APPROVAL` / `FAILED_PERMANENT`), maks. 3 próby.
- **AC3:** Pobieranie zadań atomowe (`FOR UPDATE SKIP LOCKED`), odzyskiwanie po timeoucie.

#### [NFR-VOICE-02] Wierność raportu wobec nagrania
🔗 **Kontrakt:** `VOICE-ZERO-GUESSING`, `VOICE-MEDICAL-STRIP`, `MDR-NO-INTERPRETATION`, `REPORT-APPROVAL` · **WO:** [`VOICE-REPORT-FIDELITY`](workorders/VOICE-REPORT-FIDELITY.md) · **Status:** ✅ 📝

**User story:** Jako Rodzina, chcę mieć pewność, że raport opisuje to, co się faktycznie wydarzyło — także dolegliwości, w godnej formie — a nie uspokajającą fikcję.

**Kryteria akceptacji:**
- **AC1:** Zasada „Dignity Translation" zamiast pomijania dolegliwości: godny opis + reakcja personelu + status.
- **AC2:** Brak cichego mockowania przy braku klucza API — jawny błąd.
- **AC3:** Niepoprawny JSON z modelu nie przepuszcza surowego transkryptu do strumienia behawioralnego.
- **AC4:** Prompt nie każe dopisywać „spokojnego dnia", gdy nagranie o tym nie mówi.

#### [NFR-INFRA-02] Model językowy potoku głosowego w EOG
🔗 **Kontrakt:** `INFRA-EU-REGION`, `INFRA-GROQ-TRANSCRIPTION` (ADR-009) · **WO:** [`INFRA-EU-VOICE-LLM`](workorders/INFRA-EU-VOICE-LLM.md), [`VOICE-GROQ-FALLBACK`](workorders/VOICE-GROQ-FALLBACK.md) · **Status:** ✅ 📝

**User story:** Jako placówka, chcę, żeby klasyfikacja i generowanie raportu z danych art. 9 odbywały się w EOG, a poza EOG wychodziło wyłącznie surowe audio do transkrypcji (wyjątek ADR-009).

**Kryteria akceptacji:**
- **AC1:** `TRANSCRIBE` w Groq (SCC, zerowa retencja); `CLASSIFY` i `GENERATE` u dostawcy w EOG.
- **AC2:** Do Groq nie trafia żaden prompt tekstowy z notatką ani zredagowany transkrypt.

> ⚖️ **Rozstrzygnięcie:** PR #38 (`fix/sec-eu-llm-no-fallback`) usunął fallback Groq/xAI. `apps/web/src/lib/eu-llm-client.ts` przy braku klucza EU rzuca `[EU-LLM-CONFIG]` („przełączanie na dostawcę spoza EOG jest wyłączone”), a endpoint spoza EOG kończy się `[EU-LLM-REGION]`. AC2 jest w pełni spełnione.

#### [NFR-INT-01] Integracja Polar AccessLink z buforem wsadowym
🔗 **Kontrakt:** `INT-CORE-DECOUPLED`, `INT-INGEST-PRECONDITIONS`, `INT-NORMALIZATION`, `INT-SYNC-STALENESS` · **WO:** [`INT-POLAR-ACCESSLINK`](workorders/INT-POLAR-ACCESSLINK.md), [`INT-WEARABLE-BUFFER`](workorders/INT-WEARABLE-BUFFER.md) · **Status:** ✅ 📝

**User story:** Jako placówka, chcę, żeby dane z opasek Polar trafiały do systemu automatycznie, tylko przy aktywnej zgodzie i bez duplikatów, aby karta komfortu w `SC-FAM-03` była aktualna.

**Kryteria akceptacji:**
- **AC1:** OAuth2 z nagłówkiem `Authorization: Basic` (`OAUTH_CONFIG`); token per `external_wearable_links`.
- **AC2:** Paczka odrzucana przy braku zgody lub zarchiwizowanym pensjonariuszu — jeden wpis `INGEST_REJECTED` bez PII.
- **AC3:** Normalizacja (ISO 8601 → minuty) i deduplikacja.

#### [NFR-NTF-01] Brak podwójnych powiadomień (outbox)
🔗 **Kontrakt:** `NTF-REPORT-READY`, `NTF-NO-PII` · **WO:** [`NTF-OUTBOX-CONCURRENCY`](workorders/NTF-OUTBOX-CONCURRENCY.md) · **Status:** ✅ 📝

**User story:** Jako Rodzina, chcę dostać dokładnie jedno powiadomienie o raporcie, nawet gdy workery działają równolegle.

**Kryteria akceptacji:**
- **AC1:** Atomowe blokowanie zadań (`FOR UPDATE SKIP LOCKED`), odzyskiwanie blokad po 10 min.
- **AC2:** Wykładniczy backoff, `FAILED` dopiero po 3 próbach.

#### [NFR-SEC-06] Utwardzenie API, middleware i wydajność RLS
🔗 **Kontrakt:** `SEC-SESSION`, `SEC-403-LOGGING`, `SEC-NO-PII-LOGS`, `ORG-ISOLATION` · **WO:** [`SEC-AUDIT-HARDENING`](workorders/SEC-AUDIT-HARDENING.md), [`SEC-API-HARDENING-PAGINATION`](workorders/SEC-API-HARDENING-PAGINATION.md), [`SEC-MIDDLEWARE-EDGE`](workorders/SEC-MIDDLEWARE-EDGE.md), [`SEC-RLS-PERF`](workorders/SEC-RLS-PERF.md) · **Status:** ✅ 📝

**User story:** Jako operator platformy, chcę, żeby każda trasa API była domyślnie chroniona, błędy nie ujawniały szczegółów bazy, a RLS nie spowalniał systemu przy wzroście liczby placówek.

**Kryteria akceptacji:**
- **AC1:** Middleware na brzegu z jawną białą listą tras publicznych; rola z `app_metadata`, nie `user_metadata`.
- **AC2:** Centralny wrapper autoryzacji i obsługi błędów maskujący błędy bazy.
- **AC3:** Rate limiting na trasach wrażliwych (transkrypcja, zaproszenia, rejestracja, sync).
- **AC4:** Paginacja serwerowa list; indeksy kompozytowe pod polityki RLS.

#### [NFR-SEC-08] Narzędzia deweloperskie i agenci pracują wyłącznie na celach syntetycznych
🔗 **Kontrakt:** `SEC-DEV-TARGET-GUARD`, `SYNTHETIC_TARGETS` (`integration.contract.mjs`) · **Issue:** #375 (audyt SEC-AI-001) · **Status:** 📝 PROPOZYCJA

**User story:** Jako właściciel produktu, chcę, żeby skrypty deweloperskie, testy i automaty agentów AI nie mogły połączyć się z bazą zawierającą prawdziwe dane podopiecznych, aby pomyłka w konfiguracji lub działanie agenta nie przetworzyło danych z art. 9 RODO poza produkcją.

**Kryteria akceptacji:**
- **AC1:** Dozwolone cele są jedną listą w kontrakcie (`SYNTHETIC_TARGETS`). Decyzja Michała 2026-12-04: wyłącznie lokalny Supabase (`127.0.0.1` / `localhost`, porty 54321 i 54322), bez projektów zdalnych, także bez stagingu.
- **AC2:** `scripts/setup-e2e-users.mjs`, `tools/sc-clean-db.mjs`, testy `tests/db` i `e2e/global-setup.ts` sprawdzają cel przed pierwszym połączeniem i odmawiają przy braku konfiguracji, nieznanym hoście lub porcie oraz niespójnych adresach API i bazy.
- **AC3:** Podgląd `sc-clean-db` (dry-run) wypisuje identyfikatory i liczby, bez adresów e-mail.
- **AC4:** `auto-issue` nie kopiuje `.env.local` do worktree agenta.

#### [NFR-UI-02] Widoki mobilne, odświeżony motyw i optymalizacja mediów
🔗 **Kontrakt:** `UI-ACCESSIBILITY`, `UI-FOUR-STATES` · **WO:** [`UI-MOBILE-RESIDENTS`](workorders/UI-MOBILE-RESIDENTS.md), [`UI-DESIGN-SYSTEM-REFRESH`](workorders/UI-DESIGN-SYSTEM-REFRESH.md); commity `SYS-MEDIA-OPTIMIZATION`, `UI-FEEDBACK-TOOLTIPS` · **Status:** ✅ 📝

**User story:** Jako Personel pracujący na telefonie, chcę czytelnych kart zamiast szerokich tabel, spójnego motywu i szybko ładujących się zdjęć, aby system był wygodny przy łóżku pensjonariusza.

**Kryteria akceptacji:**
- **AC1:** Poniżej 640 px lista kart pensjonariuszy zamiast tabeli; cele dotykowe zgodne z `design.contract.mjs`.
- **AC2:** Motyw zgodny z paletą „Ciepłe Zaufanie" i tokenami z kontraktu; strona logowania odświeżona.
- **AC3:** Kompresja zdjęć w przeglądarce i usuwanie metadanych EXIF przed wysłaniem.
- **AC4:** Brak natywnych `alert()`/`confirm()` — Toast i dostępny `ConfirmDialog`.
- **AC5 (Nazwisko Imię — 📝 2026-10-26):** Imię i nazwisko podopiecznego jest pokazywane jako „Nazwisko Imię” (`lib/person-name.ts`), a listy są domyślnie ułożone po nazwisku, potem imieniu, z polskim alfabetem. Wyszukiwanie znajduje osobę niezależnie od kolejności wpisanego imienia i nazwiska. Brak danych to „Brak danych”.
- **AC6 (Sortowanie tabel — 📝 2026-10-26):** Kolumny tabel sortuje się kliknięciem w nagłówek (`SortableTableHead`); ponowne kliknięcie odwraca kierunek, a nagłówek ogłasza go przez `aria-sort`. Polski alfabet, numery jak liczby („9” przed „10”), daty chronologicznie, puste wartości na końcu. Domyślnie: podopieczni po nazwisku, rejestr audytu od najnowszych.

#### [NFR-UI-03] Szablon shadcn-admin, tokeny z kontraktu i jeden akcent
🔗 **Kontrakt:** `UI-TEMPLATE-ALIGNMENT`, `UI-ACCESSIBILITY`, `MDR-NO-PHYSIO-TO-FAMILY` · **WO:** [`UI-TEMPLATE-ALIGNMENT`](workorders/UI-TEMPLATE-ALIGNMENT.md); PR #51–#54; ADR-014 · **Status:** ✅ 📝

**User story:** Jako użytkownik każdej roli (administrator, personel, bliski), chcę, żeby cała aplikacja wyglądała spójnie i spokojnie, w jednym kolorze marki, aby nie uczyć się osobnego wyglądu dla każdego panelu.

**Kryteria akceptacji:**
- **AC1:** Skala szablonu: tekst bazowy 14 px, przycisk 32 px; kontrast tekstu min. 4.5:1 w obu motywach.
- **AC2:** Wartości kolorów, rozmiarów i promieni pochodzą z `design.contract.mjs` przez wygenerowany `tokens.css` (`--sc-*`); w komponentach brak kolorów hex/rgb, klas palety portalu (`sage`/`cream`/`slate`) i palety Tailwinda.
- **AC3:** Jeden akcent (zieleń marki) w panelu administratora, personelu, portalu bliskich i na ekranach logowania; brak gradientów i cieni na kartach.
- **AC4:** Panel administratora i personelu ma zwijany pasek boczny z szablonu; stan zwinięcia jest zapamiętany, a na telefonie menu otwiera się jako panel.
- **AC5:** Kolor nie niesie oceny: stany opieki, statusy wpisów, delty i zgony w danych dziennych są neutralne; czerwień wyłącznie dla błędów technicznych i akcji destrukcyjnych.
- **AC6:** Wykresy (`ui/chart`) występują tylko w statystykach placówki w panelu administratora, nigdy w widokach bliskich (ADR-005).

> ⚖️ **Rozstrzygnięcie:** liczby z `NFR-UI-01` (17 px / 48 px) zostały świadomie zastąpione w ADR-014; ryzyko dla czytelności portalu bliskich jest opisane w ADR i do zweryfikowania w pilotażu. Pole `source` wymagania `UI-TEMPLATE-ALIGNMENT` wskazuje to story (`NFR-UI-03`).

#### [NFR-UI-04] Kontrast elementów graficznych (wykresy)
🔗 **Kontrakt:** `UI-ACCESSIBILITY` · **WO:** brak (poprawka palety); PR #55; ADR-014 (korekta) · **Status:** ✅ 📝

**User story:** Jako administrator czytający statystyki placówki, chcę, żeby każda seria wykresu była wyraźnie widoczna na tle, aby niczego nie przeoczyć przy słabszym wzroku.

**Kryteria akceptacji:**
- **AC1:** Każda seria `chart-1…5` ma kontrast co najmniej 3:1 na `bg` i `surface` w obu motywach (WCAG 1.4.11).
- **AC2:** Bramka `R24-design-a11y` sprawdza ten próg, a `sc-selftest` ma mutację, która go łamie.
- **AC3:** Serie są rozróżniane także legendą lub podpisem wartości, nie samym kolorem.
- **AC4 (rozstrzygnięte):** Seria „Nieokreślony" w wykresie stanów opieki używa wzoru kreskowanego (deseń SVG) oraz wyraźnego konturu w kolorze `chart-5` (kontrast 7,3:1 w trybie jasnym, 4,8:1 w trybie ciemnym, spełnia próg ≥ 3:1 z WCAG 1.4.11). Wartość jest podana liczbą w legendzie.

#### [NFR-UI-05] Dostępność interfejsu (WCAG 2.1 AA), semantyka kontrolek i wierność motywu ciemnego
🔗 **Kontrakt:** `UI-ACCESSIBILITY`, `UI-TEMPLATE-ALIGNMENT` · **WO:** [`UI-WIZARD-ROUNDS-A11Y-FIX`](workorders/UI-WIZARD-ROUNDS-A11Y-FIX.md) · **Status:** ✅

**User story:** Jako użytkownik korzystający z nawigacji klawiaturą, czytnika ekranu lub motywu ciemnego, chcę mieć wyraźne wskaźniki fokusu, semantyczne elementy sterujące i pełen kontrast tekstu oraz ikon, aby komfortowo korzystać z systemu bez barier dostępności i nieczytelnych elementów.

**Kryteria akceptacji:**
- **AC1 (Wskaźniki fokusu):** Wszystkie interaktywne elementy (przyciski, linki, pola formularzy, kafle wyboru łóżek) posiadają widoczny ring fokusu (`focus-visible`).
- **AC2 (Semantyka elementów klikalnych):** Elementy interaktywne są implementowane za pomocą semantycznych znaczników `<button>` / `<Link>` lub posiadają atrybuty `role="button"`, `tabIndex={0}` oraz obsługę klawiatury (`Enter`/`Space`).
- **AC3 (Kontrast ikon i motywu ciemnego):** Funkcyjne ikony posiadają kontrast co najmniej 3:1 wobec tła. Elementy akcentowe w trybie ciemnym stosują semantyczny token `text-primary-foreground` zamiast sztywnego `text-white`, zapobiegając efektowi „białe na jasnym”.

#### [NFR-UI-06] Spójna terminologia interfejsu (słownik pojęć)
🔗 **Kontrakt:** brak REQ (proponowany nowy: `UI-TERMINOLOGY`, słownik w `presentation.contract.mjs`; rozszerza `MDR-VOCABULARY`) · **Dokument:** [`MASTER_DATA_STANDARD.md`](MASTER_DATA_STANDARD.md) §2–3 · **Status:** 📝 PROPOZYCJA

**User story:** Jako użytkownik każdej roli, chcę, żeby ta sama rzecz nazywała się w całym systemie tak samo, aby nie zastanawiać się, czy „ośrodek” i „placówka” albo „Administrator Ośrodka” i „Kierownik placówki” to to samo.

**Stan zastany (audyt 2026-10-29):** „ośrodek” w 9 miejscach UI wobec 247 „placówki”, w tym kafel pulpitu „Struktura ośrodka” obok menu „Struktura placówki”. Rola `org_admin` jako „Administrator Ośrodka” (plakietka) i „administrator placówki” (5 komunikatów), podczas gdy kontrakt mówi „Kierownik placówki”. Tytuły pisane wielkimi literami („Struktura Placówki”, „Zarządzanie Placówkami”). „Podopieczny” 197 razy, „pensjonariusz” 101 razy.

**Kryteria akceptacji:**
- **AC1 (Słownik w kontrakcie):** Lista „termin w UI → zakazane synonimy” w `presentation.contract.mjs`, zgodna z `MASTER_DATA_STANDARD.md` §2.1 i §3.3: podopieczny, placówka, Kierownik placówki, limit miejsc.
- **AC2 (Reguła bramki):** Teksty widoczne dla użytkownika w `apps/web/src` nie zawierają zakazanych synonimów („ośrodek”, „dom opieki”, „DPS”, „Administrator Ośrodka”, „pensjonariusz” poza dokumentami formalnymi). Reguła działa w hookach agentów i w `verify.sh`, z mutacją w selftest.
- **AC3 (Role z kontraktu):** Nazwy ról w UI pochodzą z `ROLES.label`, a nie z tekstu wpisanego w komponencie.
- **AC4 (Pisownia zdaniowa):** Tytuły i etykiety pisane zdaniowo („Struktura placówki”).
- **AC5 (Wyjątek formalny):** „Pensjonariusz” dozwolony wyłącznie w treści umowy, klauzulach RODO i rejestrze zgód (jawna lista plików).
- **AC6 (Bez zmian w kodzie domeny):** Nazwy tabel i zmiennych (`residents`, `organizations`) bez zmian — słownik dotyczy wyłącznie warstwy widocznej dla użytkownika.

---

## 💡 USER STORIES DO ANALIZY (Backlog / poza MVP)

### [SC-ADM-04] Parowanie urządzeń BLE (integracja z bramką/hubem)
🔗 **Kontrakt:** brak REQ · **Status:** 🔭

> ⚖️ **Rozstrzygnięcie (ADR-001, ADR-002):** MVP integruje opaski przez chmurę Polar AccessLink, nie przez lokalną bramkę BLE. Gdyby hub wrócił, identyfikatory urządzeń muszą żyć w `external_wearable_links`, nie w nowej tabeli rdzenia.

**User story:** Jako Administrator, chcę zarejestrować i przypisać własne urządzenie BLE podopiecznego (poprzez centralną bramkę/hub zainstalowaną w placówce) do jego profilu w systemie, aby możliwe było zbieranie wskaźników komfortu i samopoczucia.

**Kryteria akceptacji:**
- **AC1 (Provisioning):** System umożliwia powiązanie `device_serial_number` z `resident_id` w tabeli `ble_devices`.
- **AC2 (Bezpieczeństwo hub-to-Supabase):** Bramka BLE (Hub) komunikuje się z backendem Supabase wyłącznie poprzez bezpieczne API (PostgREST / Edge Functions). Każda paczka danych jest autoryzowana za pomocą unikalnego klucza urządzenia (`device_secret`) przechowywanego w bezpiecznej tabeli `gateway_keys`.
- **AC3 (Transmisja danych):** Dane z opaski są odbierane przez Hub, buforowane (w razie utraty sieci) i wysyłane do Supabase z wykorzystaniem walidacji HMAC-SHA256 (zapobiegającej wstrzykiwaniu danych/spoofingowi).
- **AC4 (Inicjalizacja):** Po sparowaniu system automatycznie weryfikuje status urządzenia poprzez testowy „ping" od bramki.

### [SC-ADM-06] Monitoring łączności bramki BLE i integralności strumienia
🔗 **Kontrakt:** brak REQ · **Status:** 🔭

> ⚖️ **Rozstrzygnięcie (`MDR-NO-METRIC-ALARM`):** AC3 dotyczy wyłącznie alertu technicznego dla administratora o braku transmisji urządzenia — nie może być powiadomieniem o stanie pensjonariusza. Odpowiednik w kontrakcie powiadomień: `A1 device_sync_stale`.

**User story:** Jako Administrator, chcę monitorować stan połączenia bramki BLE oraz poprawność strumienia danych w czasie rzeczywistym, aby móc zareagować na awarię sprzętową lub przerwę w transmisji, zanim wpłynie to na jakość opieki.

**Kryteria akceptacji:**
- **AC1 (Heartbeat):** System monitoruje sygnał „heartbeat" wysyłany przez bramkę BLE w interwałach czasowych (np. co 5 minut). Brak sygnału przez określony czas (timeout) oznacza status `connection_degraded` dla całej placówki lub danego sektora.
- **AC2 (Wykrywanie luk w danych):** System automatycznie wykrywa brak aktywności (brak nowych wierszy w tabeli `comfort_metrics` dla aktywnego urządzenia) i flaguje to jako zdarzenie wymagające uwagi.
- **AC3 (Alertowanie):** W przypadku braku danych przez > 30 minut Administrator otrzymuje powiadomienie o „Braku strumienia danych z urządzenia [ID]".

### [SC-FAM-02] Zarządzanie zgodami na dane IoT (Consent Ledger)
🔗 **Kontrakt:** `CONSENT-LEDGER-IMMUTABLE` (AC2), `CONSENT-GRANTOR`, `CONSENT-REVOKE` · **Status:** ✅ — niezmienialność, obsługa wycofania zgód i dedykowany widok /consents w portalu rodziny zrealizowane

**User story:** Jako Rodzina, chcę mieć wgląd w stan moich zgód na przetwarzanie danych z urządzeń BLE, aby zachować kontrolę nad zakresem udostępnianych informacji o samopoczuciu mojego bliskiego.

**Kryteria akceptacji:**
- **AC1 (Dostęp):** Rodzina posiada wyłącznie uprawnienie SELECT do tabeli `consent_ledger`.
- **AC2 (Zarządzanie):** Wszelkie zmiany (dodanie/wycofanie zgody) są wprowadzane przez Administratora na wniosek rodziny i zapisywane w `consent_ledger` z datą i ID osoby modyfikującej, tworząc niezmienialny rejestr zgód.

> ⚖️ **Rozstrzygnięcie (ADR-003):** zgodę wyraża pensjonariusz albo opiekun prawny, nie rodzina. Kontrakt daje odczyt rejestru opiekunowi prawnemu — rozszerzenie odczytu na rolę `family` wymaga decyzji.

### [SC-LON-01] Agenci AI do treningu kognitywnego
🔗 **Kontrakt:** brak REQ · **Status:** 🔭 — kontekst rynkowy w [`RAPORT_DOMY_SENIORA_LONGEVITY.md`](RAPORT_DOMY_SENIORA_LONGEVITY.md)

**User story:** Jako Pensjonariusz, chcę mieć dostęp do interaktywnego agenta AI, który poprowadzi ze mną krótkie treningi pamięci i ćwiczenia poznawcze, aby stymulować mój umysł i spowalniać procesy otępienne.

**Kryteria akceptacji:**
- **AC1 (Kontekstualność):** Agent AI korzysta z uproszczonego profilu podopiecznego, aby dostosować poziom trudności ćwiczeń do jego aktualnej kondycji poznawczej.
- **AC2 (Dostępność):** Treningi dostępne są poprzez interfejs głosowy (tablet/stacja dokująca), eliminując barierę obsługi dotykowej.
- **AC3 (Raportowanie):** Postępy i wyniki ćwiczeń są agregowane w profilu podopiecznego (widoczne dla personelu i rodziny jako „Wskaźnik aktywności poznawczej").

> ⚠️ **Ryzyko MDR:** cel „spowalnianie procesów otępiennych" i ocena „kondycji poznawczej" to język terapeutyczny — przed realizacją wymaga analizy granicy wyrobu medycznego.

### [SC-LON-02] Zdalny asystent głosowy (tablet/stacja przy łóżku)
🔗 **Kontrakt:** brak REQ · **Status:** 🔭

**User story:** Jako Pensjonariusz, chcę mieć możliwość zgłoszenia dyskomfortu lub prośby o pomoc za pomocą polecenia głosowego, aby nie musieć szukać fizycznego przycisku alarmowego w chwilach słabości.

**Kryteria akceptacji:**
- **AC1 (Detekcja intencji):** System rozpoznaje słowa kluczowe (np. „potrzebuję pomocy", „boli mnie", „potrzebuję wody") i automatycznie generuje ticket dla personelu w systemie.
- **AC2 (Priorytetyzacja):** Zgłoszenia głosowe są klasyfikowane w systemie triage (np. „pilne" vs „informacyjne") i wyświetlane na tablicy pielęgniarskiej.
- **AC3 (Prywatność):** Domyślnie mikrofon urządzenia jest wyciszony lub działa w trybie „local-only" (nasłuchiwanie słowa wybudzającego), z pełnym szyfrowaniem przesyłanych komend.

> ⚠️ **Ryzyko MDR / systemu ratunkowego:** produkt z definicji *nie jest systemem ratunkowym*. Zastępowanie przycisku alarmowego wymaga osobnej decyzji prawnej przed jakąkolwiek realizacją.

### [SC-LON-03] Agregator danych dla robotów asystujących (Robot-Ready API)
🔗 **Kontrakt:** brak REQ · **Status:** 🔭

**User story:** Jako Administrator, chcę, aby system udostępniał bezpieczny interfejs API dla zewnętrznych robotów asystujących, aby mogły one operować w oparciu o aktualny kontekst opiekuńczy podopiecznego (np. stan zdrowia, preferencje, historia notatek).

**Kryteria akceptacji:**
- **AC1 (Read-only API):** Dostęp dla robotów jest ograniczony do odczytu danych kontekstowych (zredagowane podsumowanie dnia, preferencje) — brak możliwości zapisu do baz danych przez roboty na tym etapie.
- **AC2 (Bezpieczeństwo):** Dostęp do API zabezpieczony kluczem OAuth2 (dedykowanym dla urządzenia/robota), z możliwością natychmiastowego zablokowania dostępu (revoke) przez Administratora.
- **AC3 (Scope):** API udostępnia tylko dane niezbędne do asystowania przy posiłkach lub lokomocji (np. „podopieczny wymaga asekuracji przy wstawaniu"), bez dostępu do historii logów medycznych.

> ⚠️ „Stan zdrowia" w treści story przeczy AC3 i granicy MDR (`MDR-NO-INTERPRETATION`) — przy podjęciu tematu kontekst dla robotów ogranicza się do preferencji i zredagowanego podsumowania.

---

## Historia zmian dokumentu

| Data | Wersja | Zmiana |
|---|---|---|
| 2026-08-25 | 2.4 | Pierwotna specyfikacja (poza repozytorium), źródło `contracts/requirements.contract.mjs`. |
| 2026-10-04 | 2.5 | Przeniesienie do repo; mapowanie na `@REQ` i ADR; dopisanie `SC-SUP-04`, `SC-ADM-10…16`, `SC-NUR-07…10`, `SC-USR-01` oraz 7 NFR z Work Orderów; oznaczenie dwóch sprzeczności jako WYMAGA DECYZJI. |
| 2026-10-06 | 2.6 | Rozstrzygnięcie dwóch sprzeczności z v2.5 (odwracalny PESEL: PR #39, fallback Groq: PR #38; statusy zaktualizowane w `SC-NUR-10` i `NFR-INFRA-02`); kryteria `SC-ADM-08` i `SC-ADM-15` po PR #49; dopisanie `NFR-UI-03` (szablon shadcn-admin, ADR-014, PR #51–#54) i `NFR-UI-04` (kontrast wykresów, PR #55); notka ADR-014 przy `NFR-UI-01`. |
| 2026-10-10 | 2.7 | Poprawki błędów UI z audytu DevTools: spójny nagłówek sukcesu i kontrast przycisków w kreatorze przyjęcia (`SC-ADM-11`), utrwalanie rutynowej obserwacji 1-kliknięciem w `daily_logs` (`SC-NUR-08`), dodanie `NFR-UI-05` (dostępność WCAG, focus-visible, kontrast motywu ciemnego). |
| 2026-10-12 | 2.8 | Dopisanie `SC-NUR-11` (wskaźnik nieodpowiedzianych wiadomości na dashboardzie personelu i dyktowanie odpowiedzi głosowej) ze statusem 📝 PROPOZYCJA. |
| 2026-10-13 | 2.9 | Podbicie statusów `SC-ADM-15` i `SC-ADM-16` do ✅ 📝 po pełnej integracji klastrów Auth/OAuth Art. 9 (`OAUTH-GUARDIAN-CONSENTS`, PR #63), IAM (`ChangeRoleDialog`, PR #75), Caregiver (`SC-ADM-15`, PR #72) oraz potoku notatek głosowych (PR #83). |
| 2026-10-20 | 2.10 | Ujednolicenie ról pracowników placówki do dwóch poziomów (`org_admin` — Kierownik / Administrator Placówki, `nurse` — Personel opiekuńczy / Wsparcie) oraz ograniczenie dostępu do `family_messages` po stronie placówki wyłącznie do `org_admin` (`/admin/messages`; aktualizacja `SC-FAM-04`, `SC-NUR-07`, `SC-NUR-11`). |
| 2026-10-22 | 2.11 | Dopisanie `SC-SUP-05` (globalne alerty systemowe i status platformy zarządzane przez `super_admin` oraz wycofanie statycznego kafelka „Status systemu: Stabilny” z pulpitu placówki — Wariant A) ze statusem 📝 PROPOZYCJA. |
| 2026-10-24 | 2.12 | Dopisanie `SC-ADM-20` (wspólna karta podopiecznego dla personelu z widocznością sekcji według roli) ze statusem 📝 PROPOZYCJA. |
| 2026-10-28 | 2.13 | Doprecyzowanie godzin 12-godzinnych zmian personelu (07:00–19:00 i 19:00–07:00 Europe/Warsaw) w AC5 SC-NUR-08 (PR #153). |
| 2026-10-29 | 2.14 | Dopisanie `SC-NUR-12` (głosowe przekazanie zmiany), `SC-NUR-13` (moduł zadań z backlogiem i propozycjami AI), `SC-NUR-14` (raport dobowy z komunikatem o obchodzie) i `SC-ADM-21` (sekcja „Zadania” na karcie podopiecznego) ze statusem 📝 PROPOZYCJA, na podstawie decyzji Michała z ADR-021. |
| 2026-10-29 | 2.15 | Dopisanie `SC-ADM-22` (limit miejsc placówki: przekroczenie z ostrzeżeniem dla kierownika i super admina) i `NFR-UI-06` (spójna terminologia interfejsu) ze statusem 📝 PROPOZYCJA, na podstawie decyzji Michała z 2026-10-29; `MASTER_DATA_STANDARD.md` w wersji 2.0. |
| 2026-10-30 | 2.16 | Moduł zadań wg decyzji Michała z 2026-10-30: przebudowa `SC-NUR-13` (cykl zmiany, kierownik zmiany w grafiku — wariant B, źródło zadania, grupowanie per pokój/podopieczny, rozliczenie: wykonane / anulowane z powodem / przeniesione), `SC-NUR-12/AC1a` (grafik i kierownik zmiany), nowe `SC-NUR-15` (wydruk planu pracy), `SC-NUR-16` (rozliczenie z notatek głosowych) i `SC-ADM-23` (plan opieki — rejestr zadań standardowych, komponent rozwojowy) ze statusem 📝 PROPOZYCJA. |
| 2026-11-06 | 2.17 | `SC-ADM-20`: AC8 (ZSN tylko do odczytu dla personelu, decyzja Michała z 2026-11-06), AC9 (etykieta „Uwagi przyjęciowe”), AC10 (nagranie notatki głosowej z karty) ze statusem 📝 PROPOZYCJA. |
| 2026-11-16 | 2.18 | Nowe `SC-ADM-24` (źródło finansowania pobytu podopiecznego, oddzielnie od źródła pozyskania; decyzja Michała z 2026-11-16) ze statusem 📝 PROPOZYCJA. |
| 2026-11-16 | 2.19 | Nowe `SC-FAM-08` (minimalny zakres danych podopiecznego dla bliskich, bez odczytu tabeli `residents`; decyzja Michała z 2026-11-16) ze statusem 📝 PROPOZYCJA. |
| 2026-11-17 | 2.20 | Nowe `SC-ADM-25` (prywatne zdjęcie podopiecznego) i `SC-ADM-20/AC11` (pola karty edytuje się w oknie „Edytuj”) — decyzje Michała z 2026-11-17, 📝 PROPOZYCJA. |
| 2026-11-17 | 2.21 | Kanał urządzeń Zero-UI wg ADR-022 (decyzje Michała z 2026-11-16 i 2026-11-17): nowe `SC-NUR-17` (nagrywanie na urządzeniu i zrzut w stacji), `SC-NUR-18` (kolejka „Do przypisania” z podpowiedzią serwera i potwierdzeniem człowieka) i `SC-ADM-24` (rejestr urządzeń i przydział przy wydaniu) ze statusem 📝 PROPOZYCJA. |
| 2026-11-17 | 2.22 | Decyzje Michała z 2026-11-17: `SC-ADM-24` — stałe przypisanie urządzenia, zamykane tylko zwrotem; `SC-NUR-02/AC4` — audio z obu kanałów w `voice-recordings`, retencja ustawiana przez kierownika placówki albo super admina (7–90 dni, domyślnie 30), 📝 PROPOZYCJA. |
| 2026-11-19 | 2.23 | Decyzja Michała z 2026-11-19 po pomiarach na StickS3: `SC-NUR-17` dostaje ekran stanu zamiast samych sygnałów dźwiękowych (AC2, bez treści nagrań), `AC9` — restart ani wyłączenie nie kasują notatek, `AC10` — kliknięcie przycisku zasilania nie restartuje. 📝 PROPOZYCJA. |
| 2026-11-19 | 2.24 | Decyzja Michała z 2026-11-19: urządzenia są wspólne, autora ustala przedstawienie w pierwszej notatce sesji (`SC-NUR-17/AC5`, kontrakt `DEVICE_INGEST_PROTOCOL.authorship` 1.2.0). `SC-ADM-24` (rejestr urządzeń): stały przydział zastąpiony opcjonalną ewidencją wydania. 📝 PROPOZYCJA. |
| 2026-11-20 | 2.25 | Dopisanie `SC-SUP-06` (wielomodułowość platformy sterowana flagami per placówka — 9 dużych modułów systemowych + 2 flagi delegacji dla `org_admin`, issue `#303`, Work Order `WO-SUP-FEATURE-FLAGS.md`) ze statusem 📝 PROPOZYCJA. |
| 2026-11-20 | 2.26 | Doprecyzowanie `SC-SUP-06` (AC2, AC3) po review: wyłączna ścieżka zapisu `RPC_ONLY`, blokada faktycznej impersonacji na warstwie aplikacji i DB, kanoniczne mapowanie tras wieloflagowych (`REQUIRE_ALL_MATCHING`) oraz egzekwowanie w RLS i domenowych RPC. |
| 2026-11-22 | 2.27 | Propozycja nagrania ogólnego (`SC-NUR-19`), przypisania fragmentów i wyjątków (`SC-NUR-18`) oraz zamknięcia zmiany (`SC-NUR-20`). Doprecyzowanie istniejących stories nagrań, przekazania i zadań. |
| 2026-12-04 | 2.28 | Okno kontraktowe B1 (#355, decyzje Michała z 2026-12-04): rejestr urządzeń przenumerowany z `SC-ADM-24` na `SC-ADM-26` (D12); `SC-ADM-27` wskazuje `VOICE-DEVICE-CHECKIN`, `VOICE-DEVICE-RETURN-ALERT` i powiadomienia A6–A8; `SC-NUR-17` wskazuje `VOICE-DEVICE-SECURITY` i `VOICE-DEVICE-FIRMWARE-UPDATE`, a `AC11` mówi, że placówka nie wstrzymuje aktualizacji bezpieczeństwa. Po review #390: e-mail awaryjny `A9` przy nieudanym SMS-ie (`SC-ADM-27/AC8`). |
| 2026-12-04 | 2.29 | SC-SUP-07 (#414): globalny wybór transkrypcji UpCloud lub Groq, automatyczny fallback i zatrzymanie przetwarzania przed modelem przy błędzie redakcji. |
| 2026-12-04 | 2.30 | Propozycja `NFR-SEC-07` (#378, `SEC-AI-CI-SECRETS`): skan sekretów gitleaks w CI, bramka `verify` bez `secrets.*`, jednorazowy skan historii. |
| 2026-12-07 | 2.31 | Propozycja `NFR-SEC-08` (#377, `SEC-AI-LLM-EGRESS`, ADR-024): Groq jedynym dostawcą AI, dokładna lista endpointów per etap i tryb danych `VOICE_DATA_MODE`, 6 zmiennych AI z `AI_ENV`, prawdziwy model w `ai_model`, bez wczytywania `.env` w czasie działania. |
| 2026-12-08 | 2.32 | Nowa domena 0.6 „Flota urządzeń” (#456, decyzja Michała z 2026-12-08: osobna aplikacja z własną rolą, nie panel super admina): `SC-OPS-01` (stan stacji, routerów i urządzeń każdego klienta, oś zdarzeń urządzenia, statystyki sprzętu, audyt na żądanie, diagnostyka) i `SC-OPS-02` (zdalne działania naprawcze w odpowiedzi `CHECKIN`, protokół 1.4.0, lista zamknięta). Obie 📝 PROPOZYCJA, `brak REQ`. |
