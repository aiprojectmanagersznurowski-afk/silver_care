# Informacja dla personelu: urządzenia nagrywające, stacja i alert

**Wersja:** 0.1 · **Data:** 2026-12-07 · **Status:** 📝 PROJEKT do weryfikacji przez IOD placówki i kancelarię (#348)

**Dla kogo.** Personel placówki, który nagrywa notatki głosowe na urządzeniach Silver Care. Placówka przekazuje tę informację każdej osobie przed pierwszym użyciem urządzenia, razem z klauzulą informacyjną ([KLAUZULE_INFORMACYJNE_NAGRANIA.md](KLAUZULE_INFORMACYJNE_NAGRANIA.md), wersja 7.1) i instrukcją obsługi urządzenia (OPS-03).

**Powiązane:** #401, wymagania ALERT-01–12 i D8 w [VOICE_DEVICES_STATION_REQUIREMENTS.md](../architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md), procedura zgubienia urządzenia ([ZGUBIENIE_URZADZENIA.md](../procedury/ZGUBIENIE_URZADZENIA.md)).

## 1. Co robi urządzenie

- **Nagrywa tylko wtedy, gdy trzymasz wciśnięty przycisk.** Nie nagrywa w tle, nie podsłuchuje i nie ma lokalizacji.
- **Nie odtwarza nagrań i nie pokazuje ich treści ani nazwisk.**
- Po odłożeniu do stacji wysyła nagrania do Silver Care i dopiero po potwierdzeniu przyjęcia usuwa je ze swojej pamięci. Pamięć jest zaszyfrowana.
- Autora notatek system ustala na podstawie tego, jak się przedstawiasz w pierwszej notatce. Nie rozpoznaje osób po głosie i nie analizuje emocji ani tonu głosu.

## 2. Co dzieje się z notatką

Notatka zamienia się w tekst. Informacje o zdrowiu podopiecznego trafiają tylko do notatek personelu. Bliscy dostają raport o codziennym życiu wyłącznie po zatwierdzeniu przez personel i bez informacji o zdrowiu. Szczegóły, w tym okres przechowywania nagrań, są w klauzuli informacyjnej.

## 3. Stacja i alert o urządzeniu

- Po zmianie odkładasz urządzenie do stacji. Stacja ładuje urządzenie i pozwala mu wysłać nagrania.
- Jeśli urządzenie nie wróci do stacji, Silver Care wysyła alert na numery wskazane przez Kierownika placówki i pokazuje go w panelu.
- **Alert dotyczy sprzętu, nie osoby.** SMS i panel podają tylko etykietę urządzenia, nazwę zmiany i godzinę. Nie wskazują, kto miał urządzenie.
- **Dane o zwrotach do stacji nie służą ocenie pracowników.** Nie trafiają do rankingów, statystyk na osobę ani wskaźników dyscypliny. Silver Care nie tworzy takich zestawień.

## 4. Monitoring w rozumieniu Kodeksu pracy

Placówka **nie używa** urządzeń, stacji ani alertu do kontroli pracowników. Urządzenie nie jest monitoringiem wizyjnym, kontrolą poczty ani lokalizacją. Ta informacja ma charakter przejrzystości.

Gdyby placówka chciała w przyszłości wykorzystać dane o zwrotach do stacji do kontroli pracowników, stałoby się to formą monitoringu (art. 22³ Kodeksu pracy). Wymagałoby to wcześniejszego określenia celu, zakresu i sposobu w układzie zbiorowym, regulaminie pracy albo obwieszczeniu oraz poinformowania pracowników najpóźniej 2 tygodnie przed uruchomieniem (art. 22³ § 4 w związku z art. 22² § 6–10 Kodeksu pracy). Silver Care nie przewiduje takiego zastosowania.

*Do potwierdzenia przez kancelarię (#348):* czy w pilotażu wystarczy ta informacja, czy placówka powinna wpisać zasady korzystania z urządzeń do regulaminu pracy.

## 5. SMS-y i telefony

- Alerty trafiają w pierwszej kolejności na **telefony służbowe**: dyżurny zmiany i Kierownika placówki.
- Twój prywatny numer może trafić na listę odbiorców tylko wtedy, gdy sam go wskażesz albo się na to zgodzisz (art. 22¹a Kodeksu pracy). Możesz to w każdej chwili wycofać u Kierownika placówki.
- **SMS po godzinach pracy nie oznacza obowiązku reakcji.** Obowiązek reakcji poza godzinami pracy istnieje tylko wtedy, gdy placówka wyznaczy dyżur zgodnie z art. 151⁵ Kodeksu pracy.

## 6. Twoje obowiązki

- Odkładaj urządzenie do stacji po każdej zmianie.
- Zdejmuj urządzenie przed oddaniem fartucha do prania.
- Nie wynoś urządzenia z placówki.
- Zgubienie albo kradzież zgłoś od razu kierownikowi zmiany. Nie czekaj na SMS.
- Nie nagrywaj rozmów, w których nie uczestniczysz, ani osób, które sobie tego nie życzą. Notatka to Twoje krótkie podsumowanie, nie zapis cudzej rozmowy.

## 7. Pytania

Pytania o urządzenia: Kierownik placówki. Pytania o dane osobowe: IOD placówki, *uzupełnia placówka:* e-mail IOD.

## Historia zmian

| Wersja | Data | Zmiana |
|---|---|---|
| 0.1 | 2026-12-07 | Pierwszy projekt (#401) |
