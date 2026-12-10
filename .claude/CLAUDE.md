# Silver Care — reguły stałe

## Reguła nadrzędna

**Kontrakt w `contracts/*.contract.mjs` jest jedynym źródłem prawdy.** Role, uprawnienia, granica prezentacji, potok głosowy, mapowania integracji, katalog powiadomień i rejestr wymagań mieszkają tam i nigdzie indziej. Kod importuje z `@silvercare/contracts`, nie przepisuje wartości.

Nie edytuj `contracts/` ani `packages/contracts/src/generated/` bez otwartego okna kontraktowego:

```bash
node tools/sc-contract-window.mjs open <REQ-ID>
```

## Czym jest ten produkt, a czym nie jest

Silver Care to **narzędzie komunikacji i organizacji codziennego życia placówki**. Nie jest wyrobem medycznym, systemem ratunkowym ani monitoringiem stanu zdrowia. To nie jest deklaracja marketingowa — to przewidziane zastosowanie, od którego zależy klasyfikacja prawna całego produktu.

Praktyczne konsekwencje w kodzie:

- **Bliscy widzą metryki behawioralne**: kroki, długość snu, czas aktywności, godziny snu. Nic więcej.
- **Bliscy nie widzą parametrów fizjologicznych**: tętna, HRV, tętna spoczynkowego, wyniku snu. Te dane są zbierane i dostępne personelowi — zakaz dotyczy prezentacji, nie przechowywania.
- **System nie ocenia stanu zdrowia.** Wolno napisać „brak aktywności od czterech godzin". Nie wolno napisać „podejrzenie omdlenia".
- **Żadna metryka nie wyzwala powiadomienia.** Jedynym wyzwalaczem jest publikacja raportu zatwierdzonego przez personel.
- **Słowo „pacjent" jest zakazane w warstwie widocznej dla użytkownika**, łącznie z odmianą („o pacjencie"). Używaj: **podopieczny** (termin główny w UI), „senior” w tekstach opisowych dla bliskich. „Pensjonariusz” wyłącznie w dokumentach formalnych (umowa, klauzule i zgody RODO) — decyzja Michała 2026-10-29, reguła `ui-terminology`.

## Dane osobowe, zdrowotne i bezpieczeństwo (Security & GDPR/MDR)

Wszystko, co dotyczy pensjonariusza, to dane szczególnej kategorii z artykułu 9 RODO. Z tego wynika:

- **Bezwzględny obowiązek weryfikacji sesji i ról**: RLS po stronie bazy danych + weryfikacja w `api-auth.ts` na poziomie endpointów i Server Actions.
- **Surowy zakaz wysyłania niezanonimizowanych danych medycznych/PII do zewnętrznych API LLM**: dane medyczne muszą zostać wycięte przed modelem (etap REDACT).
- **Zakaz fabrykowania danych w fallbackach**: surowy zakaz wstawiania zmyślonych faktów w fallbackach (np. tekstu „spędził spokojny dzień"). Brak danych = jawna informacja o braku danych.
- **Zgodę może wyrazić wyłącznie pensjonariusz albo jego opiekun prawny.** Rola `family` nie może wyrażać ani cofać zgód — to dwie różne role, nie dwa odcienie tej samej.
- **Rejestr zgód i rejestr audytowy są niezmienialne.** Cofnięcie zgody to nowy stan przez `revoked_at`, nie edycja wiersza.
- **Nie loguj danych osobowych.** Wolno logować `residentId` jako UUID i kody techniczne. Nie wolno logować obiektów z treścią notatek, imionami, PESEL-em.
- **PESEL wyłącznie jako `pesel_hash`.** Brak wartości jawnej w bazie, w logach i w treści zaproszeń.
- **Klucz `service_role` omija RLS** i nie ma prawa pojawić się w warstwie klienta.

## Stack technologiczny i standardy inżynierskie (apps/web)

- **Stack**: **Next.js 16 (App Router), React 19, Tailwind CSS v4 (`@tailwindcss/postcss`), shadcn + `@base-ui/react`**. Zakaz używania przestarzałych konwencji z Tailwind v3 i React 18.
- **RSC domyślnie**: Domyślnie używamy **React Server Components (RSC)**. Dyrektywa `'use client'` jest dozwolona wyłącznie w małych liściach drzewa DOM wymagających hooków przeglądarkowych lub bezpośredniej interakcji ze stanem klienta.
- **Limit rozmiaru pliku**: Żaden komponent ani plik logiki nie może przekraczać **250 linii kodu**. W przypadku zbliżania się do limitu podziel komponent na mniejsze podkomponenty lub wyodrębnij logikę do pomocniczych modułów.
- **Limit zakresu zmian**: W jednym zadaniu wolno zmodyfikować maksymalnie **3 pliki** (chyba że zadanie dotyczy globalnego refaktoru typów/skryptów).

## Norma UI / Mobile-First

W całym systemie obowiązuje jedna, niesprzeczna norma UI:
- **Tekst bazowy (body)**: `14px` (`text-sm`) — skala szablonu shadcn-admin (ADR-020).
- **Minimalny dopuszczalny tekst pomocniczy**: `12px` (`text-xs`). Klasy `text-[11px]`, `text-[10px]` i mniejsze są **surowo zabronione**.
- **Minimalny cel dotykowy (touch target)**: dla przycisków i elementów interaktywnych wynosi **38x38px** (`min-h-touch min-w-touch`, ADR-018).
- Tokeny są generowane z kontraktu do `packages/contracts/src/generated/tokens.css`. Nie wpisujesz wartości kolorów ani odstępów na sztywno — używasz zmiennych CSS.
- **Kolor nie niesie oceny**: zakaz czerwieni/zieleni jako oceny stanu zdrowia. Czerwień wyłącznie dla błędów technicznych w panelu personelu.
- **Metryki prezentujesz jako fakty**, bez wykresów sugerujących trend lub ocenę kondycji (ADR-005).
- **Wspólne komponenty ekranu (ADR-017)**: nowy lub zmieniany ekran składa się z `apps/web/src/components/patterns/`: `PageHeader` (jedyny `h1` strony), `StatusBadge` (tony `neutral` i `brand`), `TableCard` z `TableStateRow` oraz `ListEmpty` / `ListLoading` / `ListError` (stany list). Nie pisz własnych nagłówków stron, plakietek statusu ani ramek tabel. Surową paletę Tailwind (np. `bg-amber-500`) blokuje reguła `ui-raw-palette`.
- **Tabela jako widok domyślny**: lista z przełącznikiem widoku (`useViewPreference`) startuje od `'table'`; kafelki są wyborem użytkownika, zapamiętywanym w przeglądarce.
- **Standard ekranu jest egzekwowany bramką** (`tools/sc.config.mjs`, hooki agentów i `verify.sh` krok 6): `ui-default-view-table`, `ui-own-page-heading` (h1 tylko przez `PageHeader`), `ui-own-status-badge` (tylko `StatusBadge`), `ui-own-table-frame` (tabela tylko w `TableCard`), `ui-list-needs-table-view` (lista kart ma widok tabeli przez `ListViewFrame`), `ui-table-cell-size` (wysokość wiersza, odstępy pionowe i rozmiar tekstu komórek tylko z `components/ui/table`). Wyjątki w `allowIn` to zastany dług z 2026-10-29 — test `ui_screen_standard_rules` pozwala tej liście tylko maleć.
- **Terminologia UI** (NFR-UI-06, słownik `UI_TERMINOLOGY` w kontrakcie, reguła `ui-terminology`): **podopieczny** („pensjonariusz” tylko w dokumentach RODO), **placówka** (nie ośrodek, dom opieki, DPS), rola `org_admin` to **Kierownik placówki** (nie „administrator placówki”), **limit miejsc** (nie pojemność), tytuły i etykiety pisane zdaniowo („Struktura placówki”).

## Potok głosowy

Architektura potoku: maskowanie PII (PESEL/tel/email) przed modelem → klasyfikacja w Groq (Customer DPA, SCC, zero retencji — ADR-024) ze strukturą `medication_event` (wyłącznie do `daily_logs` i alertu dla personelu `MedicationAlertBanner`, nigdy do `daily_reports`) → post-filtr MDR przed zapisem.
Transkrypt dzieli się na trzy strumienie **zanim** trafi do modelu:

1. `MEDICAL` — leki, diagnozy, wyniki badań, parametry życiowe oraz `medication_event`. Usuwane z transkryptu przed wysłaniem do LLM generującego raport. Zapisywane wyłącznie w brudnopisie personelu (`daily_logs`).
2. `DISCOMFORT` — zdarzenia naruszające godność. Oryginał w brudnopisie, do raportu trafia ogólny opis.
3. `BEHAVIORAL` — podstawa raportu dla bliskich (`daily_reports`).

Model **nigdy** nie ustala tożsamości pensjonariusza z nagrania. Frontend przekazuje `resident_id` jako UUID, transkrypt idzie do modelu anonimowy, złączenie następuje w pamięci funkcji brzegowej przed zapisem. Brak identyfikatora w żądaniu kończy się odmową, nie próbą rozpoznania.

## Rdzeń i warstwa integracyjna

Rdzeń nazywa się `organizations` i `residents`. Identyfikatory dostawców nie mieszkają na tabelach rdzenia — żyją w `external_wearable_links` i `external_org_links`. Nazwy `care_homes`, `patients` i `polar_user_id` są porzucone i dozwolone wyłącznie w warstwie integracyjnej.

Powód: jeden pensjonariusz może jutro mieć drugie urządzenie innego producenta. Gdyby `polar_user_id` siedział na rekordzie seniora, każdy nowy dostawca oznaczałby migrację rdzenia.

## Specyfikacja user stories

`docs/KANONICZNA_SPECYFIKACJA_USER_STORIES.md` opisuje kto, po co i w jakich scenariuszach korzysta z funkcji. Nie jest źródłem prawdy — przy sprzeczności wygrywa kontrakt i ADR. Funkcja niepokryta istniejącym story dostaje nowe story (kolejne ID w domenie, status `📝 PROPOZYCJA`) przed Work Orderem. Każde story wskazuje `@REQ` albo `brak REQ`; nowe wymaganie w kontrakcie wskazuje story w polu `source`. Zmiana zakresu funkcji = aktualizacja story w tym samym PR.

## Pętla pracy

```
PLAN → CONTRACT (jeśli trzeba) → RED → GREEN → VERIFY → REVIEW → PR CREATED (HANDOFF) → REVIEWER MERGE
```

W fazie RED powstaje wyłącznie test i musi być czerwony. W fazie GREEN wyłącznie implementacja. Sprawdzenie granicy faz:

```bash
node tools/sc-phase.mjs red    # albo green, albo contract
```

Każdy test niesie znacznik `@REQ: <ID>` wskazujący wymaganie z rejestru. Test bez znacznika nie przechodzi bramki.

**Obowiązek testów E2E dla frontendu (`apps/web`):**
Każde nowe story, widok, formularz lub zmiana interakcji w warstwie UI musi posiadać testy E2E w Playwright:
- Faza **RED** obejmuje utworzenie lub rozszerzenie testu w `e2e/` (lub dedykowanego zestawu roli w `e2e/roles/`) w oparciu o Page Object Model (`e2e/page-objects/`) ze znacznikiem `@REQ: <ID>`. Test musi być najpierw czerwony.
- Faza **GREEN** doprowadza test do zieleni bez modyfikacji asercji testowych.
- Faza **VERIFY** przed zamknięciem zadania wymaga potwierdzenia wykonania `pnpm test:e2e`.
- **Zakaz separatora `--` w komendach testowych (`pnpm` v10):** `pnpm` v10 przekazuje samodzielne `--` dosłownie do Playwrighta i Vitesta, przez co `pnpm test:e2e -- e2e/<plik>.spec.ts --project=chromium` ignoruje filtr pliku i projektu oraz uruchamia całą suitę (666 testów na `workers: 1`). Argumenty przekazuj zawsze **bez `--`**: `pnpm test:e2e e2e/<plik>.spec.ts --project=chromium`, `pnpm test:db tests/db/<plik>.test.ts`, `pnpm test tests/logic/<plik>.test.ts` (albo `pnpm exec playwright test ...`).

## Zanim zamkniesz zadanie (INFRA-SDLC-WORKFLOW)

1. Bramka jakościowa:
```bash
bash scripts/verify.sh --full
```
Etap oznaczony jako POMINIĘTY to brak dowodu, a nie sukces. Jeżeli bramka nie mogła się wykonać, powiedz to wprost zamiast raportować zieleń.

2. Przekazanie do review (Handoff):
```bash
node tools/sc-pr-handoff.mjs <NUMER-ISSUE> --pr <NUMER-PR>
```
Zadania żyją w **GitHub Issues** i na tablicy GitHub Projects **„Silver Care”** (od 2026-11-17; Trello tylko do odczytu). Zawsze na koniec pracy:
- Issue ma status **PR Created / In Review** na tablicy i jest przypisane do drugiej osoby (Darek ↔ Michał) — robi to `sc-pr-handoff`.
- Pull Request ma partnera jako recenzenta i `Closes #<issue>` w opisie, żeby scalenie zamknęło issue.
- Praca bez issue: najpierw załóż issue (`gh issue create`, etykieta `domena:*`), potem PR.

## Zasada pytań i obsługa sprzeczności (Koniec zasady „Zero Pytań”)

W projekcie **nie obowiązuje** zasada „zero pytań / pełna autonomia przy niejasnościach”.
Nowa reguła nadrzędna:
**W przypadku wykrycia sprzeczności między kontraktem, istniejącym kodem a poleceniem użytkownika — ZATRZYMAJ SIĘ i zadaj 1 precyzyjne pytanie weryfikujące przed zapisaniem plików.**

Decyzje techniczne mieszczące się w kontrakcie (odwracalne, bez wpływu na dane osobowe i granice prawne) realizujesz zgodnie z `DEFAULTS` z `autonomy.contract.mjs`. Jeśli jednak polecenie użytkownika lub istniejący kod koliduje z kontraktem lub granicami MDR/RODO — zadaj pytanie.

## Czego nie robisz sam

Otwarcie okna kontraktowego i publikacja raportu do bliskich należą do człowieka.
**Zakaz samodzielnego merge do `staging` ani `main`:** Autor nigdy nie wykonuje merge własnego Pull Requesta. Merge'a (który przez `Closes #…` zamyka issue i przenosi je do „Done”) dokonuje wyłącznie druga osoba z zespołu (Darek lub Michał) po pozytywnym Code Review.

## Gałęzie i wdrożenia

- **Nowe PR-y kierujesz do `staging`** (domyślna gałąź repozytorium). Push na `staging` wdraża podgląd „staging” na Vercelu.
- **`main` = produkcja.** Trafia tam wyłącznie PR promocyjny `staging → main`, scalany commitem scalającym (nie squash), żeby historia obu gałęzi się nie rozjeżdżała.
- **Poprawka pilna na produkcji** idzie PR-em do `main`, a potem od razu `main → staging`, żeby `staging` jej nie cofnął.
- Staging (`staging`) i produkcja (`main`) korzystają z **dwóch osobnych baz Supabase** — migracje uruchamia wyłącznie CI (`.github/workflows/migrate.yml`): push na `staging` migruje bazę stagingową, a scalenie `staging → main` migruje produkcję (po zatwierdzeniu środowiska `production`).
- **Integracja Supabase–GitHub nie wdraża migracji.** W obu projektach Supabase (Integrations → GitHub) opcja „Deploy to production” musi być **wyłączona**. Włączona wgrywa migracje zaraz po scaleniu do `main`, z pominięciem zatwierdzenia środowiska `production`, i ściga się z `migrate.yml` o tę samą bazę (#382). Kontrola przy promocji z migracją: check „Supabase Preview” nic nie wdraża, a krok „Push migrations” w „Migrate (production)” pokazuje `Applying migration …` dopiero po zatwierdzeniu. Komunikat „Remote database is up to date” przy nowej migracji oznacza, że weszła inną drogą — zgłoś to od razu.
- Lokalny development i testy bazodanowe korzystają ze **wspólnego `.env.local` w korzeniu repozytorium** (jeden zestaw zmiennych na raz, bez duplikatu `apps/web/.env.local`) oraz z lokalnego Supabase (`supabase start` z `supabase/config.toml`).

### Czy zadanie zależy od otwartego PR-a?

- Przed startem sprawdź otwarte PR-y (`gh pr list --author @me --state open`). **Limit WIP: maks. 2 otwarte PR-y na osobę** (trzeci tylko po scaleniu albo za jawną zgodą człowieka).
- **Niezależne** (domyślnie): gałąź z `origin/staging`, PR do `staging`.
- **Zależne** (wymaga niescalonego PR-a A): gałąź z gałęzi PR-a A, PR B celuje w gałąź PR-a A, w opisie `Depends on #<PR-A>`. Po scaleniu A: `git fetch origin && git rebase --onto origin/staging <ostatni-commit-A> <gałąź-B>` i `gh pr edit <B> --base staging`. Po poprawkach w A: `git rebase --update-refs` ze szczytu stosu.
- **Zmiany w `contracts/` lub `supabase/migrations/` wykonuj sekwencyjnie** (jedno takie zadanie naraz na autora aż do scalenia do `staging`). Timestamp migracji nadawaj przy rebase przed oddaniem do review (nowszy niż najnowsza migracja na `origin/staging`).
- **Po komentarzach z review** poprawiaj na tej samej gałęzi (bez nowego PR-a). **Przed scaleniem** recenzent klika „Update branch" i czeka na zielone CI.
