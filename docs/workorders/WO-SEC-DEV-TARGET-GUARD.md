# WO: SEC-DEV-TARGET-GUARD — narzędzia deweloperskie, testy i agenci tylko na celach syntetycznych (#375)

## Wymaganie
Issue **#375** (audyt SEC-AI-001, P0). Story **[NFR-SEC-08]** (📝 PROPOZYCJA). ID zmienione z NFR-SEC-07 po review #430: NFR-SEC-07 zajmuje skan sekretów w CI (#426, #378).
Kontrakt (okno 2026-12-04, commity `4a83ac41`, `c325c7b9` na `contract/375-dev-target-guard`):
- `SEC-DEV-TARGET-GUARD` (`requirements.contract.mjs`, risk HIGH):
  - AC1: lista celów wyłącznie z `SYNTHETIC_TARGETS`,
  - AC2: odmowa przed połączeniem przy braku adresu, hoście lub porcie spoza listy i niespójnych adresach API i bazy,
  - AC3: podgląd `sc-clean-db` bez e-maili,
  - AC4: `auto-issue` bez kopiowania `.env.local`.
- `SYNTHETIC_TARGETS` (`integration.contract.mjs`): hosty `127.0.0.1` i `localhost`, API 54321, baza 54322, `remoteProjects: []`. Decyzja Michała 2026-12-04: tylko lokalny Supabase, także bez stagingu.

## Stan wyjściowy (sprawdzony 2026-12-04, `origin/staging` 4ae107bf)
| Punkt wejścia | Połączenie | Sprawdzenie celu |
|---|---|---|
| `scripts/setup-e2e-users.mjs` (też `e2e/global-setup.ts` przed całym E2E) | `createClient(SUPABASE_URL, service_role)` + `postgres(DATABASE_URL)` | tylko obecność zmiennych |
| `tools/sc-clean-db.mjs` | jw., dry-run wypisuje e-mail, rolę i placówkę każdego konta | tylko obecność zmiennych |
| `tests/db/*.test.ts`: 83 pliki | każdy `postgres(process.env.DATABASE_URL!)` | brak |
| specyfikacje E2E z `postgres(...)`: 23 pliki | `DATABASE_URL` z `playwright.config.ts` | brak (chroni je tylko `global-setup`) |
| `.agents/skills/auto-issue/scripts/auto_issue.py:101-102` | kopiuje `.env.local` do worktree agenta | — |
| pozostałe skrypty z `DATABASE_URL` / `service_role` (10 plików) | patrz WYMAGA DECYZJI | brak |

## Podejście
Zamiast edytować ponad 100 plików, sprawdzenie stoi w **wspólnych punktach wejścia**:
- `tests/db` przez `globalSetup` Vitesta (tylko przy `TEST_DB=true`),
- E2E przez `setup-e2e-users.mjs`, który `e2e/global-setup.ts` uruchamia przed wszystkimi specyfikacjami,
- skrypty przez import modułu.

Odmowa w punkcie wejścia kończy przebieg, zanim jakikolwiek test otworzy połączenie.

Moduł `tools/lib/synthetic-target.mjs` czyta `SYNTHETIC_TARGETS` z `contracts/integration.contract.mjs`, tak jak inne narzędzia `tools/`, bo czysty Node nie importuje wygenerowanego TS. API:
- `assertSyntheticTarget({ apiUrl, dbUrl, need: ['api','db'] })` rzuca `SYNTHETIC_TARGET_REFUSED: <powód>`,
- powody: `missing_api`, `missing_db`, `host_not_allowed`, `port_not_allowed`, `inconsistent_hosts`, `invalid_url`.

Komunikat podaje host i port, nigdy hasła z `DATABASE_URL` ani klucza.

## Kroki (każdy RED → GREEN, ≤3 pliki aplikacji/narzędzi + test, jak w #385)
| Krok | Pliki | Test RED (`@REQ: SEC-DEV-TARGET-GUARD`) |
|---|---|---|
| **1** | `tools/lib/synthetic-target.mjs` (nowy) | `tests/logic/sec_dev_target_guard.test.ts`: dopuszcza lokalny API i bazę; odmawia przy braku adresu, zdalnym hoście (`*.supabase.co`, `*.pooler.supabase.com`), porcie spoza listy, niepoprawnym URL i niespójnych hostach; komunikat bez hasła z URL |
| **2** | `vitest.config.mjs` (+ `globalSetup` przy `TEST_DB=true`), `tests/db/target-guard.setup.mjs` (nowy), `scripts/setup-e2e-users.mjs` | w tym samym teście: setup Vitesta i `setup-e2e-users` uruchomione ze zdalnym adresem kończą się odmową, bez wywołania `postgres` ani `createClient` (podproces z zastępczym adresem, bez sieci) |
| **3** | `tools/sc-clean-db.mjs` | test: odmowa dla zdalnego celu; dry-run na zamockowanych kontach nie wypisuje adresów e-mail (tylko UUID, rola, liczby) |
| **4** | `.agents/skills/auto-issue/scripts/auto_issue.py` | rozszerzenie `tests/logic/auto_issue_automation.test.ts`: instrukcja dla agenta nie kopiuje `.env.local`, tylko generuje środowisko z `supabase status -o env` (lokalny Supabase) |
| **5** | pozostałe skrypty, wg decyzji poniżej | odmowa dla zdalnego celu w każdym skrypcie dev |

Kontrakt (2 commity) wchodzi razem z krokiem 1 w pierwszym PR.

## Konsekwencje
- `pnpm test:db` i `pnpm test:e2e` działają **tylko na lokalnym Supabase** (`supabase start`). `.env.local` wskazujący na staging albo produkcję zatrzyma przebieg na starcie z kodem `SYNTHETIC_TARGET_REFUSED`.
- CI nie zmienia się: `db-promotion.yml` używa `127.0.0.1:54322`, a `verify` nie łączy się z bazą.
- Podgląd `sc-clean-db` przestaje pokazywać e-maile. Do weryfikacji kont zostają UUID i liczby.

## Granice i ryzyka
- **RODO art. 9:** zmiana wyłącznie ogranicza zasięg narzędzi. Nie dotyka aplikacji, RLS ani danych.
- **Obejście:** ktoś może uruchomić `psql` albo własny skrypt poza modułem. To zabezpieczenie przed pomyłką i przed agentem korzystającym z narzędzi repo, a nie przed celowym działaniem. Dostęp agentów do sekretów zdalnych to #378 (decyzja właścicieli).
- **Hasło w `DATABASE_URL`:** moduł nie loguje URL. Test sprawdza, że w komunikacie nie ma hasła.

## Weryfikacja
Każdy krok: RED, GREEN, `node tools/sc-phase.mjs`, `bash scripts/verify.sh --full`. Kroki 2–3 dodatkowo: `pnpm test:db` na lokalnym Supabase (wykonuje człowiek, gdy stack jest uruchomiony) oraz próbny start z adresem zdalnym, który musi zakończyć się odmową.

## Rozstrzygnięte (Michał, 2026-12-04)
- Lista celów: wyłącznie lokalny Supabase.
- Podział na kroki: zgoda.
- Skrypty operacyjne: **opcja A** (blokada we wszystkich skryptach z dostępem do danych, operacje zdalne tylko przez CI albo panel Supabase).

## Opcje rozważone przy decyzji
1. **Skrypty operacyjne, które dziś mogą celować w zdalną bazę.** Krok 5 dotyczy 10 plików:
   - migracje i seed: `apply_bi_migrations.mjs`, `apply_migration_mfa.mjs`, `seed_bi_demo.mjs`, `seed_demo_messages.mjs`,
   - operacje na danych: `rehash-national-id.mjs` (jednorazowe przeliczenie `pesel_hash` przed migracją), `migrate-resident-photos.mjs` (przeniesienie zdjęć do prywatnego bucketu), `sc-set-super-admin.mjs`, `sc-check-users.mjs` (wypisuje konta),
   - bez dostępu do danych: `sc-generate-types.mjs` (tylko schemat), `sc-create-audit-todo-cards.mjs` (Trello, bez bazy — poza zakresem).

   Opcje:
   - **(A, rekomendowane)** blokada we wszystkich skryptach z dostępem do danych. Operacje na zdalnych bazach wyłącznie przez CI (jak migracje w `migrate.yml`) albo panel Supabase. `apply_*` i `seed_*` usunąć, jeśli są zastąpione migracjami.
   - (B) blokada tylko w skryptach deweloperskich (`seed_*`, `sc-check-users`). Skrypty operacyjne (`rehash`, `migrate-resident-photos`, `sc-set-super-admin`) dostają jawny tryb zdalny: zmienna spoza `.env.local` i potwierdzenie z nazwą projektu.
