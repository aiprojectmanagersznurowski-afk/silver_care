# Zadania grup z raportu operacyjnego

Propozycja kontraktu dla SC-ADM-28. Zależność od wejścia do raportów w #416.

## Co już istnieje

Silnik zapisuje w `operational_reports.content.action_items` tablicę tekstów po redakcji. Ekran raportu pokazuje ją w sekcji „Działania”. Zatwierdzenie raportu to osobna operacja.

Propozycje z nagrania trafiają do `shift_tasks` w stanie `PROPOSED`. Kod wyznacza następną zmianę, zachowuje źródło i używa unikalnego indeksu do ochrony przed ponowieniem. Tabela wymaga identyfikatora oraz daty zmiany. Odbiorcą jest wskazana osoba lub cała zmiana; istniejące role odbiorców raportów sterują widocznością raportów. W przejrzanym schemacie i kontraktach brakuje grup zadaniowych, członkostw i kolejek kuchni lub działu technicznego.

Wykorzystać wzorzec decyzji nad propozycją, jawne źródło na liście, audyt po identyfikatorach i deduplikację w bazie. Kolejka grupy wymaga odrębnego modelu od zadań planowanych w grafiku.

## Propozycja do okna kontraktowego

| Zasób | Zakres i reguły |
| --- | --- |
| Grupa zadaniowa | Identyfikator, placówka, nazwa i stan aktywności. Kierownik zarządza grupami własnej placówki. Archiwizacja blokuje nowe przydziały i pozostawia bieżące zadania dostępne dla uprawnionych osób. |
| Członkostwo | Konto personelu i grupa tej samej placówki. Kierownik nadaje i odbiera członkostwo. Dostęp do kolejki wynika z aktywnego członkostwa albo roli kierownika własnej placówki. |
| Kategoria raportu | Opcjonalna domyślna grupa z kluczem obcym obejmującym placówkę. Wybór można zmienić dla pojedynczej propozycji. Brak lub archiwizacja grupy wymaga wyboru przed zapisem. |
| Propozycja raportu | Niezmienny identyfikator, placówka, raport i wersja źródła. Przy pierwszym odczycie starszej tablicy tekstów serwer wyznacza identyfikatory z wersji i pozycji. Serwer odrzuca decyzję dotyczącą nieaktualnej wersji. Odrzucenie propozycji zachowuje decyzję bez tworzenia zadania. |
| Zadanie grupy | Placówka, grupa, propozycja, zredagowana treść, status, autor decyzji i źródłowy raport. Jedno zadanie na propozycję wymusza unikalność w bazie. Lista grupy pokazuje tekst i źródło. Widoczność linku oraz odczyt raportu podlegają dotychczasowym regułom odbiorców. |

Ponowienie z tym samym identyfikatorem propozycji zwraca wcześniej zapisane zadanie. Zatwierdzenie paczki odczytuje stan propozycji i grup w jednej transakcji. Kontrakt powinien rozstrzygnąć, jak traktować te same działania po regeneracji raportu. Propozycja obejmuje blokadę decyzji w trakcie wymaganej regeneracji i pokazanie wcześniejszych przydziałów przed zatwierdzeniem działań z nowej wersji.

Zapis przez RPC. Na wejściu weryfikować sesję, MFA, moduł, rolę, placówkę, dostęp do raportu i wykluczenie trybu podglądu. Przy edycji treści obowiązują walidacja długości i reguły redakcji danych z raportu. Audyt zawiera identyfikatory, wynik decyzji i aktora. Przy usunięciu raportu z powodu retencji ukryć odnośnik i zachować zadanie zgodnie z retencją kolejki. Przy wymazaniu danych unieważnić pochodną treść, której dalej dotyczy żądanie. Docelową retencję kolejki trzeba ustalić w oknie kontraktowym.

## Odbiór implementacji

Playwright z Page Object Model obejmuje przejście z raportu do kolejki na telefonie i desktopie, edycję, odrzucenie, domyślną grupę, wybór ręczny i link źródłowy. Testy bazy sprawdzają równoczesne ponowienia, nieaktualną wersję, archiwalną i obcą grupę, uprawnienia członków, retencję oraz audyt. Po zatwierdzeniu kontraktu nowe wymaganie wskazuje SC-ADM-28 w `source`.
