# Klauzule informacyjne: notatki głosowe w Silver Care

**Wersja:** 0.1 · **Data:** 2026-12-07 · **Status:** 📝 PROJEKT do weryfikacji przez IOD placówki i kancelarię (#348)

**Dokument bazowy.** Placówka jest administratorem danych i to ona przekazuje klauzule personelowi, pensjonariuszom i odwiedzającym (art. 13 i 14 RODO). Silver Care przygotowuje projekt jako podmiot przetwarzający. Pola oznaczone *uzupełnia placówka* placówka wypełnia w swojej kopii. Wypełniona kopia nie trafia do tego repozytorium.

**Powiązane:** #401, DPIA (#328), rejestr podmiotów przetwarzających ([REJESTR_PODMIOTOW_PRZETWARZAJACYCH.md](../REJESTR_PODMIOTOW_PRZETWARZAJACYCH.md)), procedura zgubienia urządzenia ([ZGUBIENIE_URZADZENIA.md](../procedury/ZGUBIENIE_URZADZENIA.md)), informacja dla personelu ([INFORMACJA_DLA_PERSONELU_URZADZENIA.md](INFORMACJA_DLA_PERSONELU_URZADZENIA.md)).

## Otwarte punkty przed przekazaniem placówce

1. **Podstawa prawna** dla każdej grupy osób. Propozycje w sekcji 2 wymagają potwierdzenia przez IOD placówki i kancelarię (#348). Dotyczy to zwłaszcza głosu personelu: zgoda w stosunku pracy rzadko jest dobrowolna, dlatego projekt proponuje inną podstawę.
2. **Dostawca modelu językowego dla danych rzeczywistych** (klasyfikacja i generowanie raportów). Dziś kontrakt dopuszcza Groq na tych etapach wyłącznie dla danych demonstracyjnych (`GROQ_DEMO_LLM`, #365). Sekcja 4 wymienia dostawców, którzy przetwarzają dane rzeczywiste na dzień wersji, i trzeba ją zaktualizować przed startem.
3. **Wynik DPIA (#328).** Klauzule muszą odpowiadać ostatecznemu opisowi przetwarzania z DPIA.
4. **Okres przechowywania dokumentacji opieki** (notatki personelu i raporty dla bliskich): zgodnie z przepisami i polityką placówki.

## 1. Wspólne informacje

| Element | Treść |
|---|---|
| Administrator | *uzupełnia placówka:* nazwa, adres, dane kontaktowe |
| Inspektor ochrony danych | *uzupełnia placówka:* e-mail IOD |
| Podmiot przetwarzający | Silver Care, *uzupełnia Silver Care:* pełna nazwa i adres; kontakt: info@silvercare.space. Przetwarza dane wyłącznie na polecenie placówki, na podstawie umowy powierzenia (art. 28 RODO) |
| Czego dotyczy przetwarzanie | Personel nagrywa krótkie notatki głosowe o codziennej opiece: na urządzeniu nagrywającym (nagrywa tylko przy wciśniętym przycisku) albo w aplikacji Silver Care na telefonie służbowym. Notatka jest zamieniana na tekst, a tekst porządkowany, żeby powstały notatki dla personelu, projekt raportu dla bliskich i zadania |
| Czym Silver Care nie jest | Silver Care jest narzędziem komunikacji i organizacji codziennego życia placówki. Nie jest wyrobem medycznym, nie ocenia stanu zdrowia i nie ocenia pracowników |

## 2. Cele, podstawy prawne i kategorie danych

| Osoby | Dane | Cel | Proponowana podstawa (do potwierdzenia, pkt 1) |
|---|---|---|---|
| Pensjonariusze | Treść notatek o pensjonariuszu, w tym informacje o zdrowiu (dane szczególnej kategorii, art. 9 RODO) | Dokumentowanie i organizacja codziennej opieki, przekazywanie informacji między zmianami, informowanie bliskich o codziennym życiu | Art. 6 ust. 1 lit. c lub e oraz art. 9 ust. 2 lit. h RODO w związku z przepisami o świadczeniu usług opiekuńczych przez placówkę |
| Personel nagrywający | Głos w nagraniu, imię i nazwisko jako autor notatki, treść wypowiedzi | Organizacja pracy i dokumentowanie opieki | Art. 6 ust. 1 lit. c lub f RODO (prawnie uzasadniony interes placówki: rzetelna dokumentacja opieki) |
| Odwiedzający i inne osoby | Głos lub wypowiedź przypadkowo uchwycone w nagraniu | Jak wyżej, wyłącznie jako skutek uboczny nagrania notatki | Art. 6 ust. 1 lit. f RODO |

Bliscy pensjonariusza dostają raport o codziennym życiu wyłącznie po zatwierdzeniu przez personel. Raport nie zawiera informacji o zdrowiu: leki, diagnozy i parametry zostają w notatkach personelu.

## 3. Jak działa przetwarzanie z użyciem AI

- **Transkrypcja.** Nagranie jest zamieniane na tekst przez model rozpoznawania mowy.
- **Maskowanie przed modelem językowym.** Przed porządkowaniem tekstu system usuwa numery PESEL, telefony i adresy e-mail. Model nie dostaje imienia ani nazwiska pensjonariusza ze strony systemu: placówka wskazuje pensjonariusza przed nagraniem, a powiązanie następuje po stronie Silver Care.
- **Rozdzielenie treści.** Informacje medyczne trafiają wyłącznie do notatek personelu. Do projektu raportu dla bliskich trafia tylko opis codziennego życia.
- **Decyzję podejmuje człowiek.** Raport dla bliskich publikuje personel po przeczytaniu. System nie podejmuje decyzji wywołujących skutki prawne wobec osób (art. 22 RODO).
- **Czego system nie robi:** nie rozpoznaje osób po głosie, nie analizuje emocji ani tonu głosu i nie ocenia pracy personelu.

## 4. Odbiorcy i przekazywanie danych poza EOG

Dane przetwarzają w imieniu placówki Silver Care i jego dostawcy (podprzetwarzający):

| Dostawca | Rola | Miejsce przetwarzania |
|---|---|---|
| Supabase | Baza danych i przechowywanie nagrań | UE (Frankfurt) |
| Vercel | Hosting aplikacji | *do potwierdzenia w rejestrze podmiotów przetwarzających* |
| UpCloud (serwer Silver Care) | Transkrypcja i maskowanie danych | Polska (Warszawa) |
| Groq | Transkrypcja nagrań (zamiennie z serwerem Silver Care) | USA, na podstawie standardowych klauzul umownych, z zerową retencją |
| SMSAPI | SMS do bliskich i alerty o urządzeniach, bez treści notatek | UE |

Lista dostawców modelu językowego dla danych rzeczywistych jest otwartym punktem 2. Aktualna lista podprzetwarzających jest w rejestrze podmiotów przetwarzających.

## 5. Okres przechowywania

- **Nagrania i ich transkrypty:** 30 dni od nagrania, chyba że placówka ustawi inny okres w zakresie 7–90 dni. Po tym czasie plik i transkrypt są trwale usuwane.
- **Na urządzeniu nagrywającym:** tylko do odłożenia urządzenia do stacji i potwierdzenia przyjęcia nagrania, zwykle w ramach jednej zmiany. Pamięć urządzenia jest zaszyfrowana.
- **Notatki personelu i raporty dla bliskich:** *uzupełnia placówka* (otwarty punkt 4).

## 6. Prawa osób

Każdej osobie przysługuje prawo dostępu do danych, sprostowania, usunięcia, ograniczenia przetwarzania oraz sprzeciwu wobec przetwarzania opartego na art. 6 ust. 1 lit. e lub f RODO. Każda osoba może wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa). W sprawie danych należy kontaktować się z IOD placówki.

## 7. Wersje do przekazania

### 7.1 Personel (art. 13 RODO)

Do wręczenia każdej osobie, która nagrywa notatki, przed pierwszym nagraniem, razem z informacją dla personelu. Treść: sekcje 1–6, z wierszem „Personel nagrywający” z sekcji 2. Potwierdzenie zapoznania się przechowuje placówka.

### 7.2 Pensjonariusze i ich opiekunowie prawni (art. 14 RODO)

Do przekazania pensjonariuszowi albo jego opiekunowi prawnemu przed pierwszym nagraniem notatki o pensjonariuszu, w formie zrozumiałej dla odbiorcy. Treść: sekcje 1–6, z wierszem „Pensjonariusze” z sekcji 2. Źródło danych: personel placówki opisujący codzienną opiekę.

### 7.3 Odwiedzający (informacja warstwowa)

Krótka informacja przy wejściu i na tablicy ogłoszeń, z odesłaniem do pełnej klauzuli w sekretariacie:

> Personel placówki nagrywa krótkie notatki głosowe o codziennej opiece, korzystając z systemu Silver Care. Notatka może przypadkowo uchwycić Twój głos. Nagrania są usuwane po *uzupełnia placówka: liczba* dniach i nie służą rozpoznawaniu osób. Administratorem danych jest *uzupełnia placówka: nazwa*. Pełna informacja: sekretariat placówki, kontakt z IOD: *uzupełnia placówka: e-mail IOD*.

## Historia zmian

| Wersja | Data | Zmiana |
|---|---|---|
| 0.1 | 2026-12-07 | Pierwszy projekt (#401) |
