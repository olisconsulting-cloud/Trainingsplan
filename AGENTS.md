# Trainingsplan — Offline-Trainings-App für Progressive Overload

@CONTEXT.md
@REFERENCES.md

Die `@`-Zeilen sind zugleich Claude-Code-Imports; andere Tools folgen
der Klartext-Anweisung: CONTEXT.md und REFERENCES.md mitlesen.

Eine Trainings-App fürs Handy, die Oliver für sich selbst baut: Training
planen, loggen, abhaken und den Kraftfortschritt sehen. Sie läuft ohne
Internet und soll so gut werden, dass er sie an Freunde weitergibt.

## Projektverständnis

- **Kernlogik Doppelprogression:** Wiederholungsbereich 6–9. Erst steigen die
  Wiederholungen von 6 auf 9. Sind 9 geschafft, steigt das Gewicht und die
  Wiederholungen fallen auf 6 zurück. Die App berechnet die nächste
  Zielvorgabe selbst.
- **Offline zuerst:** keine Internetverbindung nötig, kein Konto, keine
  Cloud. Die Daten liegen auf dem Gerät.
- **Selbst einstellbar:** Übungen, Zielsätze, Trainingstage und alle Daten
  legt der Nutzer selbst fest. Die App gibt keinen Plan vor.
- **Weitergabe an Freunde:** Die App muss ohne Erklärung und ohne Olivers
  Daten bei jemand anderem funktionieren.
- **Tech-Stack:** PWA aus reinem HTML/CSS/JS, ohne Abhängigkeiten und ohne
  Build (ADR 001). Code in `src/`, Tests in `tests/` (`npm test`).
- Wenn eine App-Datei geändert wird: `VERSION` in `sw.js` erhöhen, sonst
  laden installierte Apps die alte Fassung.

## Mitwirkende

Oliver (Auftraggeber, einziger Erstnutzer, entscheidet) + Claude als
Sparringspartner und Umsetzer. Spätere Nutzer: Olivers Freunde.

## Arbeitsweise

- Sprache: Deutsch, einfache Wörter. Oliver ist kein Entwickler — technische
  Begriffe beim ersten Auftreten in einem Halbsatz erklären.
- Oliver diktiert oft per Spracheingabe. Unklare Wörter erst als Verhörer
  prüfen, dann nachfragen.
- Wenn eine Entscheidung den Tech-Stack, das Datenmodell oder die
  Progressionsregel ändert: vorher fragen und als ADR in `decisions/` notieren.
- Wenn eine Ansicht gebaut oder geändert wird: auf Handy-Breite (390 px)
  ansehen, bevor sie als fertig gilt.
- CONTEXT.md ist Living-Doc — wenn `last_updated` >30 Tage: "Aktueller Stand" review. <!-- spark:living-doc -->

## Aktueller Fokus (Stand: 2026-12-08)

1. Version 3 im Gym testen und Feedback von Oliver einarbeiten; Wochenplan mit ihm festlegen.
2. Live: https://olisconsulting-cloud.github.io/Trainingsplan/ — Update mit `git push origin main:gh-pages`.

## Dokument-Index

- `src/` — App-Code: `progression.js` (6–9-Regel), `store.js` (Daten, Plan), `app.js` (Oberfläche)
- `tests/` — Tests der Logik
- `produkt/` — was die App kann: Progression, Trainingstag, Planung, Rückblick, Übungen
- `design/` — wie sie aussieht und sich anfühlt
- `decisions/` — getroffene Entscheidungen (ADRs)

Craft-Principles: siehe `decisions/000-craft-principles.md` — bei Konflikt mit einer Säule: Entscheidung anpassen, nicht Säulen. <!-- spark:craft -->

## IMPORTANT — Critical Rules

- Trainingsdaten des Nutzers nie löschen oder überschreiben, ohne dass er es
  ausdrücklich bestätigt — sie sind der ganze Wert der App.
- Keine Funktion darf eine Internetverbindung voraussetzen.
