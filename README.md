# Trainingsplan

Eine Trainings-App fürs Handy, die ohne Internet läuft. Sie plant die
Trainingstage, führt am Trainingstag Übung für Übung durch und rechnet nach
der 6–9-Regel aus, was als Nächstes dran ist: erst mehr Wiederholungen, dann
mehr Gewicht. Jedes Training wird abgehakt, die Sätze pro Woche werden
gezählt, und ein Rückblick zeigt den Kraftfortschritt über die Zeit.

Alle Daten bleiben auf dem Gerät. Kein Konto, keine Cloud.

## Auf dem iPhone installieren

1. Die App-Adresse in **Safari** öffnen (siehe „Veröffentlichen").
2. Unten auf **Teilen** tippen, dann **Zum Home-Bildschirm**.
3. Ab jetzt startet sie wie jede App — auch im Flugmodus.

Sicherung: im Tab **Übungen** unter „Deine Daten" eine Datei speichern.

## Veröffentlichen (GitHub Pages)

Einmalig im Repo auf GitHub: **Settings → Pages → Build and deployment →
Source: Deploy from a branch → Branch: `main`, Ordner `/ (root)` → Save**.
Nach ein bis zwei Minuten läuft die App unter
`https://olisconsulting-cloud.github.io/Trainingsplan/`.

## Setup für Entwicklung

```bash
npm test          # Tests der Progressions- und Plan-Logik
npm start         # lokaler Server auf http://localhost:8080
```

Keine Abhängigkeiten, kein Build-Schritt. Nach jeder Änderung an einer
App-Datei `VERSION` in `sw.js` erhöhen.
