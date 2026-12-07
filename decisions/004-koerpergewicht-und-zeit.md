# 004 — Übungen mit Körpergewicht und auf Zeit

Status: Active
Datum: 2026-12-07

## Context

Oliver trainiert neben Hantelübungen auch Dips (Körpergewicht) und eine
Halteübung an der Dipstange (L-Sit, aktuell 20 Sekunden). Die 6–9-Regel aus
ADR 002 kannte nur Gewicht × Wiederholungen. Außerdem brauchte es einen Weg,
seine Übungen auf sein Handy zu bringen, ohne sie Freunden vorzugeben.

## Decision

- **Körpergewicht:** Startgewicht 0. Angezeigt wird nur die Wiederholungszahl.
  An der oberen Grenze kommt die Steigerung als Zusatzgewicht dazu.
- **Zeit:** Übung mit `unit: 'sec'`. Der Bereich gilt in Sekunden, der Schritt
  ist 5 Sekunden (`repStep`). Die Fokus-Ansicht hat einen Timer; Stopp hakt
  den Satz mit der gehaltenen Zeit ab.
- **Steigerung 0:** An der oberen Grenze bleibt das Ziel dort (`kind: 'top'`),
  bis der Nutzer die Grenze erhöht.
- **Einstieg:** `startReps` legt fest, mit wie vielen Wiederholungen eine
  Übung beginnt (z. B. Bankdrücken 60 kg × 7).
- **Vorlagen per Link:** `?plan=oliver` bietet an, die Übungen aus
  `src/presets.js` hinzuzufügen. Es wird nichts gelöscht oder überschrieben;
  Übungen, die es dem Namen nach schon gibt, werden übersprungen.

## Consequences

- Der Rückblick zeigt je nach Übung Maximalkraft, beste Wiederholungen oder
  längste Zeit.
- Wiederholungen von Zeit-Übungen zählen nicht in „Wiederholungen“ und
  „kg bewegt“ auf dem Abschluss-Bildschirm, ihre Sätze zählen aber mit.
- Freunde sehen Olivers Übungen nur, wenn sie den Link mit `?plan=oliver`
  öffnen.
