# Design — wie die App aussieht und sich anfühlt

Richtung: geerdet, elegant, Athletic Luxury, Premium Minimalistic.
Übersichtlich, simpel, effizient.

## Sub-Themen

- **Typografie** — geerdete Schriften: ruhig, kräftig, gut lesbar auf
  Armlänge im Gym. Keine verspielten oder technisch-kalten Fonts.
- **Fokus-Ansicht pro Übung** — eine Übung groß im Zentrum, Zielvorgabe als
  größtes Element, alles andere tritt zurück.
- **Abhak- und Fortschritts-Momente** — Abhaken und Rückblick sollen sich
  nach Belohnung anfühlen: hochwertig und zurückhaltend, nicht laut.

## Umsetzung (Stand 2026-12-07)

Alle Werte stehen als Variablen oben in `src/styles.css`.

- Farben: Eisen `#16181b` als Grund, Kreide `#f1eee7` für Schrift, Messing
  `#cdac6c` als einziger Akzent, für Flächen als Verlauf (`--brass-grad`).
- Schrift: Archivo (variabel), Zahlen und Titel breit gesetzt (112–125 %).
- Tiefe: Licht von oben. Flächen haben eine helle Oberkante (`--hair`) und
  einen weichen Schatten (`--lift`); Messing-Knöpfe leuchten nach (`--glow`).
- Bewegung: ein Auftritt pro Ansichtswechsel (`main.enter`), dazu Antworten
  auf Tippen (Scheibe füllt sich, Ring zeichnet sich). Sonst nichts.

## Regeln für diesen Bereich

- Wenn eine Ansicht mehr als eine Hauptaussage hat: aufteilen oder kürzen.
- Bedienelemente im Trainings-Ablauf sind mit dem Daumen einhändig erreichbar
  und mindestens 44 px hoch.
- Akzentfarbe sparsam: höchstens ein Akzent pro Ansicht.

## Leitidee: Jeder Satz ist eine Scheibe

Ein geloggter Satz ist eine Messing-Scheibe auf dem Stapel seines Tages
(`.stack` in `src/styles.css`, `stack()` in `src/app.js`). Geplante Sätze sind
blasse Scheiben. Dieses Bild ist das Erkennungszeichen der App und gehört in
jede Übersicht über Tage. Bewegung nur beim Wechsel der Ansicht oder der
Woche (`main.enter`, `main.replay`), nie beim einzelnen Abhaken im Weg.
