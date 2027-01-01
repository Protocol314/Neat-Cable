import { COURSE_LEVELS } from '../config/levels.js';
import { mulberry32, shuffle } from './rng.js';

const EPOCH = Date.UTC(2000, 0, 1);
const DAY_MS = 86_400_000;

// Each row uses an authored equipment layout and puzzle pattern. The seed
// changes port pairings and cable paths. Some seeds break a chain, so never
// pass arbitrary date values to levelGen. Test every allowed pair before use.
// Changing this schedule or its underlying layouts requires a new revision.
const POOL = [
  ['course-05', [
    6071711, 2440975, 8744287, 8852253, 4525897, 3925016, 4887129, 9499255,
    8073014, 7302106, 3555705, 6924242, 2984112, 4716710, 6365435, 4149132,
  ]],
  ['course-08', [
    9540426, 3058874, 9517505, 4817947, 4004892, 2871139, 5102521, 9359204,
    5800780, 7680286, 5407701, 9389817, 3262618, 8314900, 9435373, 1247091,
  ]],
  ['course-17', [
    1113283, 6230538, 3657460, 5648547, 1587229, 6418734, 4716224, 5255524,
    6525300, 3612415, 4338504, 2562807, 9942825, 1817029, 3792149, 3321966,
  ]],
  ['course-16', [
    6971362, 7776496, 2975807, 7668337, 3128348, 4666935, 2228086, 4681969,
    8428007, 8914214, 1031002, 3887284, 3478407, 2524446, 7510589, 3343653,
  ]],
  ['course-09', [
    6730734, 5236671, 5734996, 4069033, 3400184, 4594166, 4618634, 6282633,
    8395957, 5518960, 4536276, 6646674, 9567307, 1209986, 3956866, 1635828,
  ]],
  ['course-06', [
    5598892, 2912191, 5455685, 5237941, 1932212, 1509615, 3064476, 5724485,
    5480561, 5392536, 1058019, 2407666, 7335586, 4802137, 8728482, 4095149,
  ]],
  ['course-07', [
    2727594, 8762432, 2395676, 1871573, 3852497, 8032409, 7560971, 3913173,
    7418341, 5092979, 3569402, 7178829, 4597751, 5709076, 2992190, 3526225,
  ]],
  ['course-18', [
    6035639, 2176630, 7984218, 9042602, 5285573, 5841319, 1273179, 2784429,
    3995268, 3256927, 9022167, 1045233, 1783069, 4226201, 8825158, 2784742,
  ]],
];

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function isDailyDate(day) {
  if (typeof day !== 'string' || day.length !== 10 || !/^20\d\d-\d\d-\d\d$/.test(day)) return false;
  const parsed = new Date(day);
  return Number.isFinite(parsed.getTime()) && utcDay(parsed) === day;
}

/** Everyone gets the same Cleaning board at midnight UTC, for both palettes. */
export function dailySpec(day) {
  if (!isDailyDate(day)) return null;
  const ordinal = (Date.parse(day) - EPOCH) / DAY_MS;
  const [id, seeds] = POOL[ordinal % POOL.length];
  const base = COURSE_LEVELS.find(spec => spec.id === id);
  // Visit every template in turn. Shuffle each full cycle deterministically
  // so all 128 layouts appear once before a new sequence begins.
  const round = Math.floor(ordinal / POOL.length);
  const cycle = Math.floor(round / seeds.length);
  const seed = shuffle(seeds.slice(), mulberry32(cycle))[round % seeds.length];
  return {
    ...base, id: 'daily-' + day, dailyDate: day, recordRevision: 1, seed,
    // Bench Switch's hand-tuned offsets only apply to its original seed.
    looseEndOffsets: undefined,
  };
}
