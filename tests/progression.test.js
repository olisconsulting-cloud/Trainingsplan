import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextTarget, evaluate, e1rm } from '../src/progression.js';

const ex = { sets: 3, repMin: 6, repMax: 9, startWeight: 60, step: 2.5 };
const sets = (w, ...reps) => reps.map((r) => ({ weight: w, reps: r }));

test('erstes Mal: Startgewicht mit 6 Wiederholungen', () => {
  assert.deepEqual(nextTarget(ex, null), { weight: 60, reps: 6, kind: 'start', last: null });
});

test('alle Sätze geschafft: eine Wiederholung mehr', () => {
  const t = nextTarget(ex, sets(60, 7, 7, 7));
  assert.equal(t.weight, 60);
  assert.equal(t.reps, 8);
  assert.equal(t.kind, 'reps');
});

test('schwächster Satz zählt: 8, 8, 7 → Ziel 8', () => {
  const t = nextTarget(ex, sets(60, 8, 8, 7));
  assert.equal(t.reps, 8);
  assert.equal(t.last.reps, 7);
});

test('alle Sätze mit 9: Gewicht hoch, zurück auf 6', () => {
  const t = nextTarget(ex, sets(60, 9, 9, 9));
  assert.deepEqual([t.weight, t.reps, t.kind], [62.5, 6, 'up']);
});

test('nur ein Satz mit 9 reicht nicht', () => {
  const t = nextTarget(ex, sets(60, 9, 8, 8));
  assert.deepEqual([t.weight, t.reps], [60, 9]);
});

test('zu wenige Sätze: Ziel bleibt auf dem geschafften Niveau', () => {
  const t = nextTarget(ex, sets(60, 9, 9));
  assert.deepEqual([t.weight, t.reps, t.kind], [60, 9, 'hold']);
});

test('unter 6 geschafft: Ziel ist mindestens 6', () => {
  const t = nextTarget(ex, sets(62.5, 5, 4, 4));
  assert.equal(t.reps, 6);
});

test('Sätze mit leichterem Gewicht (Aufwärmen) zählen nicht', () => {
  const t = nextTarget(ex, [{ weight: 40, reps: 9 }, ...sets(60, 9, 9, 9)]);
  assert.equal(t.weight, 62.5);
});

test('schwereres Gewicht als geplant wird Arbeitsgewicht', () => {
  const ev = evaluate([...sets(60, 9), ...sets(65, 6, 6)]);
  assert.deepEqual(ev, { weight: 65, reps: 6, count: 2 });
});

test('Kommazahlen bleiben sauber (1,25 kg Schritte)', () => {
  const t = nextTarget({ ...ex, step: 1.25 }, sets(22.35, 9, 9, 9));
  assert.equal(t.weight, 23.6);
});

test('eigener Wiederholungsbereich 8–12', () => {
  const ex2 = { ...ex, repMin: 8, repMax: 12 };
  assert.equal(nextTarget(ex2, null).reps, 8);
  assert.equal(nextTarget(ex2, sets(20, 12, 12, 12)).reps, 8);
  assert.equal(nextTarget(ex2, sets(20, 12, 12, 12)).weight, 22.5);
});

test('geschätzte Maximalkraft steigt mit Wiederholungen', () => {
  assert.ok(e1rm(60, 8) > e1rm(60, 7));
  assert.equal(e1rm(60, 0), 0);
});
