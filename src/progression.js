// Doppelprogression 6–9 (siehe decisions/002-progressionsregel.md).
// Reine Funktionen ohne Zugriff auf Speicher oder DOM, damit sie testbar sind.

export const round = (x) => Math.round(x * 100) / 100;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Wertet einen vergangenen Durchgang einer Übung aus.
 * Arbeitsgewicht = schwerstes Gewicht des Durchgangs; nur Sätze mit diesem
 * Gewicht zählen. "Geschafft" = die schwächste Wiederholungszahl dieser Sätze.
 */
export function evaluate(sets) {
  const done = (sets || []).filter((s) => s && s.reps > 0);
  if (done.length === 0) return null;
  const weight = Math.max(...done.map((s) => s.weight));
  const atWeight = done.filter((s) => s.weight === weight);
  const reps = Math.min(...atWeight.map((s) => s.reps));
  return { weight, reps, count: atWeight.length };
}

/**
 * Nächste Zielvorgabe für eine Übung.
 * @param ex       Übung mit sets, repMin, repMax, startWeight, step
 * @param lastSets Sätze des letzten Durchgangs ([{weight, reps}]) oder null
 * @returns {weight, reps, kind, last}
 *   kind: 'start' (erstes Mal) | 'up' (Gewicht hoch) | 'reps' (mehr Wdh./Sekunden)
 *         | 'hold' (wiederholen) | 'top' (obere Grenze, keine Steigerung eingestellt)
 * Optional: ex.repStep (Schritt, Standard 1), ex.startReps (Einstieg), ex.unit 'sec' für Zeit.
 */
export function nextTarget(ex, lastSets) {
  const last = evaluate(lastSets);
  const inc = ex.repStep || 1;
  if (!last) {
    const reps = clamp(ex.startReps ?? ex.repMin, ex.repMin, ex.repMax);
    return { weight: round(ex.startWeight), reps, kind: 'start', last: null };
  }
  const complete = last.count >= ex.sets;
  if (complete && last.reps >= ex.repMax) {
    // Ohne Steigerung (z. B. Halteübung ohne Zusatzgewicht) bleibt das Ziel an der oberen Grenze.
    if (!(ex.step > 0)) return { weight: round(last.weight), reps: ex.repMax, kind: 'top', last };
    return { weight: round(last.weight + ex.step), reps: ex.repMin, kind: 'up', last };
  }
  const reps = clamp(complete ? last.reps + inc : last.reps, ex.repMin, ex.repMax);
  return { weight: round(last.weight), reps, kind: reps > last.reps ? 'reps' : 'hold', last };
}

/** Geschätzte Maximalkraft für einen Satz (Epley). Für den Verlauf im Rückblick. */
export function e1rm(weight, reps) {
  if (!reps) return 0;
  return round(weight * (1 + reps / 30));
}

export function bestE1rm(sets) {
  return Math.max(0, ...(sets || []).filter((s) => s.reps > 0).map((s) => e1rm(s.weight, s.reps)));
}
