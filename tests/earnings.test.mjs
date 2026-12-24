import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_SETTINGS,
  addDaysISO,
  centsToInput,
  endOfWeekISO,
  entriesForDay,
  entriesForMonth,
  entriesForWeek,
  formatEUR,
  parseAmountToCents,
  parseAppData,
  recentDays,
  removeLastParcel,
  startOfWeekISO,
  summarize,
} from "../lib/earnings.ts";

let seq = 0;
function entry(date, kind, amountCents) {
  seq += 1;
  return {
    id: `e${seq}`,
    date,
    kind,
    amountCents,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

// Štvrtok 24. 12. 2026; týždeň pondelok 21. 12. – nedeľa 27. 12. 2026.
const entries = [
  entry("2026-12-24", "sps-small", 100),
  entry("2026-12-24", "sps-small", 100),
  entry("2026-12-24", "sps-small", 100),
  entry("2026-12-24", "sps-large", 250),
  entry("2026-12-24", "sps-box", 80),
  entry("2026-12-24", "sps-box", 80),
  entry("2026-12-24", "wolt", 2550),
  entry("2026-12-24", "bolt", 1800),
  entry("2026-12-21", "wolt", 1000), // pondelok toho istého týždňa
  entry("2026-12-27", "bolt", 500), // nedeľa toho istého týždňa
  entry("2026-12-20", "wolt", 9999), // nedeľa predchádzajúceho týždňa
  entry("2026-12-28", "wolt", 9999), // pondelok ďalšieho týždňa
  entry("2026-11-30", "sps-large", 250), // predchádzajúci mesiac
  entry("2027-01-01", "sps-large", 250), // ďalší mesiac
];

test("predvolené ceny SPS sú 1,00 / 2,50 / 0,80 €", () => {
  assert.deepEqual(DEFAULT_SETTINGS, {
    smallCents: 100,
    largeCents: 250,
    boxCents: 80,
  });
});

test("denný súčet s rozdelením SPS / Wolt / Bolt Food", () => {
  const day = summarize(entriesForDay(entries, "2026-12-24"));
  assert.equal(day.spsCents, 710); // 3×1,00 + 2,50 + 2×0,80
  assert.equal(day.woltCents, 2550);
  assert.equal(day.boltCents, 1800);
  assert.equal(day.totalCents, 5060);
  assert.deepEqual(day.parcelCounts, {
    "sps-small": 3,
    "sps-large": 1,
    "sps-box": 2,
  });
});

test("týždenný súčet je pondelok až nedeľa", () => {
  assert.equal(startOfWeekISO("2026-12-24"), "2026-12-21");
  assert.equal(endOfWeekISO("2026-12-24"), "2026-12-27");
  // Nedeľa patrí do týždňa, ktorý sa ňou končí.
  assert.equal(startOfWeekISO("2026-12-27"), "2026-12-21");
  assert.equal(startOfWeekISO("2026-12-20"), "2026-12-14");

  const week = summarize(entriesForWeek(entries, "2026-12-24"));
  assert.equal(week.totalCents, 5060 + 1000 + 500);
});

test("mesačný súčet zahŕňa len zvolený mesiac", () => {
  const month = summarize(entriesForMonth(entries, "2026-12-24"));
  assert.equal(month.totalCents, 5060 + 1000 + 500 + 9999 + 9999);
});

test("odstránenie posledného balíka kategórie", () => {
  const after = removeLastParcel(entries, "2026-12-24", "sps-box");
  const day = summarize(entriesForDay(after, "2026-12-24"));
  assert.equal(day.parcelCounts["sps-box"], 1);
  assert.equal(day.totalCents, 5060 - 80);
  // Pôvodné pole sa nemení a chýbajúca kategória nič nepokazí.
  assert.equal(entries.length, 14);
  assert.equal(removeLastParcel(entries, "2026-12-25", "sps-box"), entries);
});

test("história posledných dní", () => {
  const history = recentDays(entries, "2026-12-24", 7);
  assert.equal(history.length, 7);
  assert.equal(history[0].date, "2026-12-24");
  assert.equal(history[0].summary.totalCents, 5060);
  assert.equal(history[3].date, "2026-12-21");
  assert.equal(history[3].summary.totalCents, 1000);
  assert.equal(history[6].date, "2026-12-18");
  assert.equal(history[6].summary.totalCents, 0);
});

test("parsovanie súm so slovenskou čiarkou aj bodkou", () => {
  assert.equal(parseAmountToCents("25,50"), 2550);
  assert.equal(parseAmountToCents("25.50"), 2550);
  assert.equal(parseAmountToCents("25"), 2500);
  assert.equal(parseAmountToCents(" 0,80 € "), 80);
  assert.equal(parseAmountToCents("1,5"), 150);
  assert.equal(parseAmountToCents(""), null);
  assert.equal(parseAmountToCents("-5"), null);
  assert.equal(parseAmountToCents("abc"), null);
  assert.equal(parseAmountToCents("1,234"), null);
});

test("formátovanie súm po slovensky", () => {
  assert.equal(formatEUR(430).replace(/ /g, " "), "4,30 €");
  assert.equal(centsToInput(250), "2,50");
  assert.equal(addDaysISO("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysISO("2027-01-01", -1), "2026-12-31");
});

test("validácia importovanej zálohy", () => {
  const valid = parseAppData({
    version: 1,
    settings: { smallCents: 100, largeCents: 250, boxCents: 80 },
    entries,
  });
  assert.ok(valid);
  assert.equal(valid.entries.length, entries.length);

  assert.equal(parseAppData(null), null);
  assert.equal(parseAppData({ settings: {}, entries: [] }), null);
  assert.equal(
    parseAppData({
      version: 1,
      settings: { smallCents: 100, largeCents: 250, boxCents: 80 },
      entries: [{ id: "x", date: "24.12.2026", kind: "wolt", amountCents: 1, createdAt: "" }],
    }),
    null,
  );
  assert.equal(
    parseAppData({
      version: 1,
      settings: { smallCents: 100, largeCents: 250, boxCents: 80 },
      entries: [{ id: "x", date: "2026-12-24", kind: "iny", amountCents: 1, createdAt: "" }],
    }),
    null,
  );
});
