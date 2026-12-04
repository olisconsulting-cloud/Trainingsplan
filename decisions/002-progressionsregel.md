# 002 — Progressionsregel: Doppelprogression 6–9

Status: Active
Datum: 2026-12-04

## Context

Olivers Regel: Wiederholungen von 6 auf 9 steigern; sind 9 geschafft, Gewicht
hoch und zurück auf 6. Offen war, was „9 geschafft" bei mehreren Sätzen heißt
und wie Sonderfälle laufen. Umgesetzt in `src/progression.js`, abgesichert in
`tests/progression.test.js`.

## Decision

- **Arbeitsgewicht** eines Durchgangs = das schwerste Gewicht darin. Nur Sätze
  mit diesem Gewicht zählen (Aufwärmsätze fallen raus).
- **Geschafft** = die schwächste Wiederholungszahl dieser Sätze.
- Alle Zielsätze mit dem Arbeitsgewicht gemacht **und** geschafft ≥ obere
  Grenze → Gewicht + Steigerung, Ziel = untere Grenze.
- Alle Zielsätze gemacht, aber unter der oberen Grenze → Ziel = geschafft + 1.
- Weniger Sätze als geplant → Ziel = geschafft (gleiches Niveau wiederholen).
- Das Ziel liegt immer innerhalb der Grenzen (unter 6 geschafft → Ziel 6).
- Grenzen (Standard 6–9), Zielsätze und Steigerung stellt der Nutzer pro
  Übung ein.

## Consequences

- „Alle Sätze mit 9" ist strenger als „ein Satz mit 9" und verhindert zu
  frühe Gewichtssprünge. Oliver hat diese Annahme nicht ausdrücklich
  bestätigt — zu ändern an einer Stelle (`nextTarget`).
- Ein manuell schwereres Gewicht wird automatisch neues Arbeitsgewicht.
- Kein automatisches Zurückgehen (Deload) bei wiederholtem Scheitern; das
  Ziel bleibt, bis es geschafft ist.
