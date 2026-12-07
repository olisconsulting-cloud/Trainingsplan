// Vorlagen, die über einen Link geladen werden: …/Trainingsplan/?plan=<name>
// Sie fügen nur Übungen hinzu, die es dem Namen nach noch nicht gibt.

const base = { sets: 3, repMin: 6, repMax: 9 };

export const PRESETS = {
  oliver: {
    title: 'Olivers Übungen',
    exercises: [
      { ...base, name: 'Bankdrücken', startWeight: 60, startReps: 7, step: 2.5 },
      { ...base, name: 'Bizeps-Curls', startWeight: 14, startReps: 10, step: 1 },
      { ...base, name: 'Dips', startWeight: 0, step: 2.5 },
      { ...base, name: 'Kurzhantel-Rudern einarmig', startWeight: 25, step: 2 },
      { sets: 3, repMin: 20, repMax: 40, repStep: 5, unit: 'sec', name: 'L-Sit', startWeight: 0, step: 0 },
    ],
  },
};
