---
description: "Wylistuj przypisane issues, wybierz jedno do refinementu i po komendzie start odpal pełną automatyzację do PR"
---

<!-- WYGENEROWANE z .claude/commands/auto_issue.md przez tools/sc-port-antigravity.mjs — nie edytuj ręcznie. -->

Uruchom procedurę ze skilla `auto-issue` (`.agents/skills/auto-issue/SKILL.md`) dla argumentów: {{args}}

Obowiązkowa kolejność 3 etapów:
1. **`auto_issue` (Pre-flight):** Uruchom `node tools/sc-auto-queue.mjs --include-codex`, zweryfikuj czy lokalny Codex odpowiada oraz pokaż pełną listę wszystkich otwartych zadań przypisanych do mnie (zmapowanych na `docs/KANONICZNA_SPECYFIKACJA_USER_STORIES.md`). Poproś o wybór **jednego** numeru issue. Nic nie zmieniaj w kodzie ani w gałęziach.
2. **Refinement (Read-only):** Po wyborze jednego issue przeczytaj jego treść, komentarze (`gh issue view`) i powiązany kod. Zadaj obowiązkowe pytanie: „Czy to zadanie zależy od któregoś z otwartych PR-ów? Jeśli tak, podaj numer” (zapisz wynik w `refined_spec` i przekaż jako `depends_on_pr`, jeśli podano numer). Ustal ze mną zakres, pliki, wymagania `@REQ`, testy (unit / Playwright POM) oraz ewentualne ryzyka kontraktowe/MDR/RODO. Pokaż podsumowanie refinementu i czekaj na słowo **`start`**.
3. **`start` (Pełna autonomia do PR):** Dopiero po moim `start` odpal `run_workflow` ze skryptem `.agents/skills/auto-issue/scripts/auto_issue.py`, przekazując `issue`, `base_branch` (domyślnie `staging` z pre-flightu), opcjonalnie `depends_on_pr`, `reviewer: "aiprojectmanagersznurowski-afk"` oraz `refined_spec`. Zero pytań pośrednich aż do otwarcia Pull Requesta (nigdy nie rób merge).
