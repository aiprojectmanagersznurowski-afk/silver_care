# Silver Care — Work Orders (Karty Pracy)

## Status i Przeznaczenie Katalogu

Wszystkie historyczne, zrealizowane karty prac (Work Orders) zostały przeniesione do katalogu archiwalnego:
📁 [`docs/workorders/archive/`](./archive/)

### Hierarchia Źródeł Prawdy

1. **Nadrzędne Źródło Prawdy:**
   - Jedynym nadrzędnym źródłem prawdy dla struktur danych, uprawnień RLS, reguł walidacji, tokenów UI i identyfikatorów wymagań są kontrakty w **`contracts/*.contract.mjs`** (oraz generowane z nich moduły `@silvercare/contracts`).
2. **Warstwa Narracyjna User Stories:**
   - Kontekst biznesowy, opisy ról i scenariusze użytkowników opisane są w **`docs/KANONICZNA_SPECYFIKACJA_USER_STORIES.md`** (w przypadku jakiejkolwiek sprzeczności z kontraktem — wygrywa kontrakt).
3. **Zarządzanie Zadaniami:**
   - Zadania prowadzone są w **GitHub Issues** i na tablicy GitHub Projects **„Silver Care”** (zgodnie z przypisaniem do autora i przekazaniem do review przez `node tools/sc-pr-handoff.mjs <NUMER_ISSUE> --pr <NUMER_PR>`).
   - Nowe dokumenty Work Order (`WO-<REQ-ID>.md`) są tworzone wyłącznie w sytuacjach, gdy zadanie wymaga sformalizowanego, wieloetapowego planowania architektonicznego przed otwarciem okna kontraktowego.
