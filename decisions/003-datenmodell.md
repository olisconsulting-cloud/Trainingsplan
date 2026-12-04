# 003 — Datenmodell: Übungen, Einheiten, Trainings

Status: Active
Datum: 2026-12-04

## Context

Die App braucht einen Wochenplan, abhakbare Trainings, Verschieben,
spontane Übungen und einen Verlauf pro Übung — offline, in einem einzigen
gespeicherten Objekt. Umgesetzt in `src/store.js`, Tests in `tests/store.test.js`.

## Decision

Ein Objekt unter dem Schlüssel `trainingsplan.v1`:

- `exercises` — Übung mit Name, Zielsätzen, Wiederholungsgrenzen,
  Startgewicht, Steigerung. Entfernen setzt `archived`, der Verlauf bleibt.
- `workouts` — Einheit (z. B. „Oberkörper") mit Wochentagen (0 = Montag)
  und Übungsreihenfolge. Ab `activeFrom` eingeplant.
- `sessions` — ein Training an einem Tag mit Status (`planned`, `done`,
  `skipped`) und den geloggten Sätzen je Übung. `workoutId: null` = spontan.
  `origin` = ursprünglicher Tag, wenn verschoben.

Geplante Trainings werden aus dem Wochenplan **berechnet** und erst
gespeichert, wenn man sie startet, verschiebt oder auslässt. „Verpasst" ist
kein gespeicherter Status, sondern ergibt sich aus: geplant, nicht erledigt,
Tag vorbei.

## Consequences

- Der Wochenplan lässt sich ändern, ohne alte Trainings anzufassen.
- Wer die Wochentage einer Einheit rückwirkend ändert, verschiebt auch die
  vergangenen „verpasst"-Markierungen dieser Einheit.
- Sicherung = genau dieses Objekt als JSON-Datei; Import prüft die Grundform
  und ersetzt erst nach Bestätigung.
