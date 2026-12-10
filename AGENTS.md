# Silver Care — instrukcje dla agentów

Wspólna podstawa dla wszystkich narzędzi agentowych. Szczegóły: `.agents/rules/` i `.claude/CLAUDE.md`.

## Reguła nadrzędna

**Kontrakt w `contracts/*.contract.mjs` jest jedynym źródłem prawdy.** Kod importuje z `@silvercare/contracts`, nie przepisuje wartości. Zmiana kontraktu wymaga otwartego okna: `node tools/sc-contract-window.mjs open <REQ-ID>`.

## Czym jest ten produkt

Narzędzie komunikacji i organizacji codziennego życia placówki. **Nie jest wyrobem medycznym, systemem ratunkowym ani monitoringiem stanu zdrowia.** To przewidziane zastosowanie, od którego zależy klasyfikacja prawna całego produktu.

- Bliscy widzą: kroki, czas aktywności, długość i godziny snu.
- Bliscy nie widzą: tętna, HRV, tętna spoczynkowego, wyniku snu. Dane są zbierane i dostępne personelowi — zakaz dotyczy prezentacji.
- Wolno: „brak aktywności od czterech godzin". Nie wolno: „podejrzenie omdlenia".
- Żadna metryka nie wyzwala powiadomienia. Jedynym wyzwalaczem jest publikacja raportu.
- Słowo „pacjent" jest zakazane w warstwie widocznej dla użytkownika, łącznie z odmianą.

## Dane artykułu 9, prywatność i bezpieczeństwo (Security & GDPR/MDR)

- Bezwzględny obowiązek weryfikacji sesji i ról: RLS w bazie + `api-auth.ts` na poziomie endpointów i Server Actions.
- Surowy zakaz wysyłania niezanonimizowanych danych medycznych/PII do zewnętrznych API LLM (etap REDACT usuwa dane medyczne).
- Zakaz fabrykowania danych w fallbackach (np. wstawiania tekstu „spędził spokojny dzień"). Brak danych = jawna informacja o braku danych.
- Zgodę wyraża pensjonariusz albo opiekun prawny. Rola `family` nie może wyrażać ani cofać zgód.
- Rejestr zgód i rejestr audytowy są niezmienialne.
- Nie loguj danych osobowych. UUID i kody techniczne — tak.
- PESEL wyłącznie jako `pesel_hash`.
- Klucz `service_role` nigdy w warstwie klienta.

## Stack technologiczny i standardy inżynierskie (apps/web)

- Stack w `apps/web`: **Next.js 16 (App Router), React 19, Tailwind CSS v4 (`@tailwindcss/postcss`), shadcn + `@base-ui/react`**. Zakaz używania przestarzałych konwencji z Tailwind v3 i React 18.
- Domyślnie używamy **React Server Components (RSC)**. Dyrektywa `'use client'` jest dozwolona wyłącznie w małych liściach drzewa DOM wymagających hooków przeglądarkowych lub bezpośredniej interakcji.
- **Limit rozmiaru pliku:** Żaden komponent ani plik logiki nie może przekraczać **250 linii kodu**.
- **Limit zakresu zmian:** W jednym zadaniu wolno zmodyfikować maksymalnie **3 pliki** (chyba że zadanie dotyczy globalnego refaktoru typów/skryptów).

## Norma UI / Mobile-First

W całym systemie obowiązuje jedna, niesprzeczna norma UI:
- Tekst bazowy (body): `14px` (`text-sm`) — skala szablonu shadcn-admin (ADR-020).
- Minimalny dopuszczalny tekst pomocniczy: `12px` (`text-xs`). Klasy `text-[11px]`, `text-[10px]` i mniejsze są **surowo zabronione**.
- Minimalny cel dotykowy (touch target) dla przycisków/interakcji: `38x38px` (`min-h-touch min-w-touch`, ADR-018).
- Tokeny są generowane z kontraktu do `packages/contracts/src/generated/tokens.css`. Używaj zmiennych CSS.
- Kolor nie niesie oceny stanu pensjonariusza (brak czerwieni/zieleni jako oceny). Metryki prezentowane jako fakty (ADR-005).
- Wspólne komponenty ekranu (ADR-017): nowy lub zmieniany ekran składa się z `apps/web/src/components/patterns/`: `PageHeader` (jedyny `h1` strony), `StatusBadge` (tony `neutral` i `brand`), `TableCard` z `TableStateRow` oraz `ListEmpty` / `ListLoading` / `ListError` (stany list). Nie pisz własnych nagłówków stron, plakietek statusu ani ramek tabel. Surową paletę Tailwind (np. `bg-amber-500`) blokuje reguła `ui-raw-palette`.
- Tabela jako widok domyślny: lista z przełącznikiem widoku (`useViewPreference`) startuje od `'table'`.
- Standard ekranu egzekwuje bramka (`tools/sc.config.mjs`, hooki i `verify.sh` krok 6): `ui-default-view-table`, `ui-own-page-heading`, `ui-own-status-badge`, `ui-own-table-frame`, `ui-list-needs-table-view`, `ui-table-cell-size`. Wyjątki w `allowIn` to zastany dług z 2026-10-29 — test `ui_screen_standard_rules` pozwala tej liście tylko maleć.
- Terminologia UI (NFR-UI-06, `UI_TERMINOLOGY`, reguła `ui-terminology`): podopieczny („pensjonariusz” tylko w dokumentach RODO), placówka (nie ośrodek), Kierownik placówki (nie „administrator placówki”), limit miejsc (nie pojemność), pisownia zdaniowa tytułów.

## Potok głosowy

Przed modelem maskuj PII, w tym PESEL, telefon i e-mail. Strumień `MEDICAL` pozostaje w ograniczonym obiegu personelu w `daily_logs`, a `medication_event` zasila tam także `MedicationAlertBanner`. Do modelu raportowego w EOG (DPA, zero retencji) trafiają wyłącznie zredagowane fakty. `DISCOMFORT` daje ogólny opis, a `BEHAVIORAL` jest podstawą szkicu w `daily_reports`. Przed zapisem treści raportu stosuj post-filtr MDR.

W trybie `APP` aplikacja przekazuje UUID wybranego podopiecznego. W `APP_GENERAL` i `DEVICE` serwer dopasowuje fragment do rejestru właściwej placówki zgodnie z `RESIDENT_ASSIGNMENT`. Jedno spójne dopasowanie przypisuje szkic, a wyjątki rozstrzyga uprawniony kierownik. Tożsamość pochodzi z wyboru w aplikacji, rejestru lub ręcznej decyzji. Model pracuje na przygotowanych faktach bez danych identyfikujących.

## Rdzeń i integracja

Rdzeń: `organizations`, `residents`. Identyfikatory dostawców żyją w `external_wearable_links` i `external_org_links`. Nazwy `care_homes`, `patients`, `polar_user_id` są porzucone.

## Specyfikacja user stories

`docs/KANONICZNA_SPECYFIKACJA_USER_STORIES.md` to narracyjna warstwa dokumentacji (kto, po co, scenariusze). **Nie jest źródłem prawdy** — przy sprzeczności wygrywa kontrakt i ADR.

- Funkcja niepokryta istniejącym story → nowe story z kolejnym ID w domenie (np. `SC-NUR-11`) **przed** Work Orderem, ze statusem `📝 PROPOZYCJA`.
- Każde story ma linię `🔗 Kontrakt` z ID `@REQ` albo `brak REQ`; nowe wymaganie w kontrakcie wskazuje story w polu `source`.
- Zmiana zakresu funkcji = aktualizacja story w tym samym PR co kod.

## Przepływ Git

- Każde standardowe zadanie zaczynaj od pobrania aktualnego `origin/staging` (`git fetch origin staging`) i utworzenia z niego osobnej gałęzi roboczej.
- Wypchnij gałąź roboczą na GitHub i otwórz PR do `staging`. PR scala druga osoba z zespołu po pozytywnym review.
- Zmiany zebrane na `staging` trafiają na produkcję zbiorczym PR-em `staging → main`, scalanym commitem scalającym.
- Pilna poprawka produkcyjna ma osobną ścieżkę opisaną w [instrukcjach projektu](.claude/CLAUDE.md).

### Czy zadanie zależy od otwartego PR-a?

- Przed rozpoczęciem pracy sprawdź swoje otwarte PR-y (`gh pr list --author @me --state open`).
- **Niezależne** (domyślnie): gałąź z `origin/staging`, PR do `staging`. Kolejność scalania nie ma znaczenia.
- **Zależne** (potrzebuje kodu z niescalonego PR-a A): gałąź z gałęzi PR-a A, PR B celuje w gałąź PR-a A, w opisie `Depends on #<PR-A>`. Gdy A zostanie scalony: `git fetch origin && git rebase --onto origin/staging <ostatni-commit-A> <gałąź-B>`, potem zmień bazę PR-a B na `staging` (`gh pr edit <B> --base staging`). Po poprawkach z review w A: `git rebase --update-refs` ze szczytu stosu.
- **Limit WIP: maks. 2 otwarte PR-y na osobę.** Trzeci tylko po scaleniu któregoś albo za jawną zgodą człowieka.
- **Zadania dotykające `contracts/` albo `supabase/migrations/` wykonujemy sekwencyjnie.** Nie startuj drugiego takiego zadania, dopóki poprzednie twoje nie jest scalone do `staging`.
- **Timestamp migracji nadawaj przy rebase tuż przed oddaniem do review**, nie przy pierwszym commicie. Musi być większy niż najnowsza migracja na `origin/staging`.
- **Po komentarzach z review** autor poprawia na tej samej gałęzi, bez nowej gałęzi i bez nowego PR-a.
- **Przed scaleniem** recenzent klika „Update branch" i czeka na zielone CI (`staging` wymaga aktualnej gałęzi).

## Pętla

```
PLAN → CONTRACT (jeśli trzeba) → RED → GREEN → VERIFY → REVIEW → PR CREATED (HANDOFF) → REVIEWER MERGE
```

`node tools/sc-phase.mjs red|green|contract` pilnuje granicy faz. Każdy test niesie `@REQ: <ID>`.

Dla zmian i scenariuszy w warstwie frontendu (`apps/web`): faza RED wymaga testów Playwright E2E w `e2e/` z Page Object Model, a weryfikacja obejmuje `pnpm test:e2e`.

**Zakaz separatora `--` w komendach testowych (`pnpm` v10):** `pnpm` v10 przekazuje samodzielne `--` dosłownie do Playwrighta i Vitesta, przez co `pnpm test:e2e -- e2e/<plik>.spec.ts --project=chromium` ignoruje filtr pliku i projektu i uruchamia całą suitę (666 testów na `workers: 1`). Argumenty przekazuj zawsze **bez `--`**: `pnpm test:e2e e2e/<plik>.spec.ts --project=chromium`, `pnpm test:db tests/db/<plik>.test.ts`, `pnpm test tests/logic/<plik>.test.ts` (albo `pnpm exec playwright test ...`).

## Przed zamknięciem zadania (INFRA-SDLC-WORKFLOW)

1. Bramka jakościowa:
```bash
bash scripts/verify.sh --full
```
Etap POMINIĘTY to brak dowodu, nie sukces.

2. Przekazanie do review (Handoff)

Zadania prowadź w GitHub Issues i na tablicy GitHub Projects „Silver Care”. Otwórz lub zaktualizuj pull request, powiąż go z numerem issue i przekaż kompletne zadanie drugiej osobie (Darek ↔ Michał).

```bash
node tools/sc-pr-handoff.mjs <NUMER_ISSUE> --pr <NUMER_PR>
```

Skrypt przypisuje recenzenta, aktualizuje status GitHub Project na **PR Created / In Review** i dodaje `Closes #<NUMER_ISSUE>`. Przy częściowej integracji użyj `Refs #<NUMER_ISSUE>`. Handoff obejmuje PR, który dostarcza cały zakres issue.

## Zasada pytań i obsługa sprzeczności (Koniec zasady „Zero Pytań”)

W projekcie **nie obowiązuje** zasada „zero pytań / pełna autonomia przy niejasnościach”.
Nowa reguła nadrzędna:
**W przypadku wykrycia sprzeczności między kontraktem, istniejącym kodem a poleceniem użytkownika — ZATRZYMAJ SIĘ i zadaj 1 precyzyjne pytanie weryfikujące przed zapisaniem plików.**

## Czego nie robisz sam

Otwarcie okna kontraktowego i publikacja raportu do bliskich należą do człowieka.
**Zakaz samodzielnego merge do gałęzi głównej (`main`):** Autor nigdy nie wykonuje merge własnego Pull Requesta. Merge'a i przeniesienia issue do statusu Done w GitHub Projects dokonuje wyłącznie druga osoba z zespołu (Darek lub Michał) po pozytywnym Code Review.
