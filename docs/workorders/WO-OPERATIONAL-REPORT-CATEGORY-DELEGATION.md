# Delegowane tworzenie kategorii raportów operacyjnych

Propozycja dla SC-ADM-29 do zatwierdzenia przez właściciela kontraktu. Punktem wejścia jest konfiguracja raportów z istniejącym `OrganizationReportConfigsPanel`. Opcjonalna grupa zależy od kontraktu SC-ADM-28.

## Zmiana kontraktu do zatwierdzenia

- W `OPERATIONAL_REPORT_ENGINE.categoryCreatedBy` dopuścić `org_admin:own` pod dwiema flagami `module_voice_and_reports` i `allow_org_admin_report_config`, z MFA i bez trybu podglądu. Aktualną ścieżkę platformową zachować.
- Uzupełnić akceptację i `source` w `VOICE-DOCK-REPORTS` o SC-ADM-29. W kontrakcie ról jawnie zapisać delegowane tworzenie wyłącznie przez RPC. Zachować bazowe uprawnienia tabeli bez bezpośredniego INSERT dla `authenticated`.
- Wprowadzić osobny RPC dla kierownika z semantyką wyłącznie INSERT. Istniejący RPC platformowy jest upsertem i przyjmuje pola archiwizacji oraz wymagania zatwierdzenia. Kierownik używa domyślnych wartości tych pól z kontraktu. Placówka pochodzi z uwierzytelnionej sesji; warstwa API i RPC egzekwują zakres, flagi, MFA, rolę oraz blokadę podglądu.
- Nazwa, opis i wygenerowany kod przechodzą przez istniejące walidatory limitów i identyfikatorów rejestru. Wykorzystać unikalność `(organization_id, category_code)`; konflikt nie nadpisuje kategorii. Rejestrować zdarzenie utworzenia wraz z aktorem i identyfikatorem kategorii. Domyślna grupa musi być aktywna i należeć do tej samej placówki.
- Odbiorcy pochodzą z `allowedRecipientRoles`, harmonogram z `allowedSchedules`, a sekcje z `allowedSections`. Potok nadal przetwarza zredagowane fakty zgodnie z dotychczasowymi wymaganiami.

## Formularz

W trybie delegowanym przycisk „Dodaj kategorię” otwiera formularz przy wspólnej tabeli kategorii. Pola to „Nazwa kategorii”, „Jakie fakty pasują do kategorii”, „Harmonogram”, „Sekcje”, „Odbiorcy” i „Domyślna grupa zadań” z wyborem „Bez domyślnej grupy”. Opis powinien podpowiadać przykłady ogólnych faktów, np. usterkę wyposażenia lub zmianę w organizacji posiłków. Pole grupy pokazuje wyłącznie aktywne grupy własnej placówki. Po zapisie formularz zamyka się i odświeża tabelę. Przy konflikcie lub błędzie zachowuje wpisane dane i wskazuje problem.

Rozszerzyć istniejący formularz i współdzielić pola harmonogramu, sekcji i odbiorców z trybem platformowym. Korzystać z istniejących komponentów formularza oraz tabeli. Stan bez delegacji zachowuje możliwość odczytu kategorii.

## Odbiór po otwarciu okna kontraktowego

Playwright z Page Object Model obejmuje zapis z grupą i bez grupy, konflikt kodu, widok po wyłączeniu delegacji i prezentację na telefonie oraz desktopie. Testy API i DB obejmują obcą placówkę lub grupę, konto bez MFA, tryb podglądu, wyłączony moduł, wyłączoną delegację i role spoza kontraktowej listy. Osobno sprawdzić, że istniejący upsert platformowy zachowuje uprawnienia.

Kod uprawnień, schemat i formularz wymagają zatwierdzenia zmiany kontraktu przez człowieka.
