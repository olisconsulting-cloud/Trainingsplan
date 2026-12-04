# 001 — Tech-Stack: Offline-Web-App ohne Build-Schritt

Status: Active
Datum: 2026-12-04

## Context

Die App soll aufs Handy, ohne Internet laufen, kein Konto brauchen und sich
an Freunde weitergeben lassen. Oliver ist kein Entwickler; jede Abhängigkeit
und jeder Build-Schritt ist eine Stelle, die später kaputtgehen kann.

## Decision

Installierbare Web-App (PWA) aus reinem HTML, CSS und JavaScript (ES-Module),
ohne Framework, ohne npm-Abhängigkeiten, ohne Build-Schritt. Ein Service
Worker (`sw.js`) legt alle Dateien im Gerät ab. Daten liegen im
`localStorage` des Geräts. Gehostet wird statisch über GitHub Pages.
Schrift (Archivo, OFL) liegt im Repo, nicht bei Google Fonts.
Tests laufen mit dem eingebauten `node --test`.

## Consequences

- Leichter: Weitergabe per Link, Installation über „Zum Home-Bildschirm“,
  kein App Store, keine Wartung von Abhängigkeiten.
- Schwerer: keine Synchronisation zwischen Geräten; iOS kann Web-App-Daten
  löschen, wenn die App lange nicht genutzt wird — dagegen gibt es die
  Sicherung als Datei (Übungen-Tab) und `navigator.storage.persist()`.
- Jede Änderung an einer App-Datei verlangt eine neue `VERSION` in `sw.js`,
  sonst sehen installierte Apps die alte Fassung.
- `localStorage` reicht für Jahre an Trainingsdaten (wenige MB). Wird es eng,
  ist IndexedDB der nächste Schritt.
