/**
 * Čistá logika aplikácie „Kuriérske zárobky“.
 *
 * Všetky sumy sa ukladajú a počítajú v centoch (celé čísla),
 * aby nevznikali chyby z desatinných čísel. Každý záznam si
 * pamätá sumu v čase zápisu, takže zmena ceny v nastaveniach
 * spätne nemení staré záznamy.
 */

export type EntryKind =
  | "sps-small"
  | "sps-large"
  | "sps-box"
  | "wolt"
  | "bolt";

export type ParcelKind = "sps-small" | "sps-large" | "sps-box";

export interface Entry {
  id: string;
  /** Lokálny dátum vo formáte YYYY-MM-DD. */
  date: string;
  kind: EntryKind;
  /** Suma v centoch v čase zápisu. */
  amountCents: number;
  /** ISO čas vytvorenia záznamu. */
  createdAt: string;
}

export interface Settings {
  smallCents: number;
  largeCents: number;
  boxCents: number;
}

export interface AppData {
  version: 1;
  settings: Settings;
  entries: Entry[];
}

/** Predvolené ceny SPS podľa aktuálneho nastavenia: 1,00 € / 2,50 € / 0,80 €. */
export const DEFAULT_SETTINGS: Settings = {
  smallCents: 100,
  largeCents: 250,
  boxCents: 80,
};

export const STORAGE_KEY = "kurierske-zarobky:v1";

export const PARCEL_LABELS: Record<ParcelKind, string> = {
  "sps-small": "Malý balík",
  "sps-large": "Veľký balík",
  "sps-box": "Doručenie do boxu",
};

export const KIND_LABELS: Record<EntryKind, string> = {
  ...PARCEL_LABELS,
  wolt: "Wolt",
  bolt: "Bolt Food",
};

export function priceForParcel(settings: Settings, kind: ParcelKind): number {
  if (kind === "sps-small") return settings.smallCents;
  if (kind === "sps-large") return settings.largeCents;
  return settings.boxCents;
}

export function emptyData(): AppData {
  return { version: 1, settings: { ...DEFAULT_SETTINGS }, entries: [] };
}

/* ------------------------------------------------------------------ */
/* Formátovanie a parsovanie súm                                       */
/* ------------------------------------------------------------------ */

/** 430 -> "4,30 €" */
export function formatEUR(cents: number): string {
  return new Intl.NumberFormat("sk-SK", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

/** 250 -> "2,50" (na predvyplnenie vstupov v nastaveniach) */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * Rozparsuje sumu zadanú používateľom na centy.
 * Prijíma slovenskú desatinnú čiarku aj bodku: "25,50", "25.50", "25".
 * Vráti null pri neplatnom vstupe.
 */
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.trim().replace(/\s/g, "").replace("€", "");
  if (!/^\d+([.,]\d{1,2})?$/.test(cleaned)) return null;
  const normalized = cleaned.replace(",", ".");
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/* ------------------------------------------------------------------ */
/* Dátumy (lokálne, bez posunu časového pásma)                          */
/* ------------------------------------------------------------------ */

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

/** "2026-12-24" -> Date na poludnie lokálneho času (bezpečné voči DST). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Pondelok týždňa, do ktorého patrí daný dátum. */
export function startOfWeekISO(iso: string): string {
  const date = parseISODate(iso);
  const day = date.getDay(); // 0 = nedeľa
  const diffToMonday = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diffToMonday);
  return toISODate(date);
}

export function endOfWeekISO(iso: string): string {
  return addDaysISO(startOfWeekISO(iso), 6);
}

/** "2026-12-24" -> "2026-12" */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function formatDateSK(iso: string): string {
  return new Intl.DateTimeFormat("sk-SK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseISODate(iso));
}

export function formatDateShortSK(iso: string): string {
  return new Intl.DateTimeFormat("sk-SK", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).format(parseISODate(iso));
}

export function formatMonthSK(iso: string): string {
  return new Intl.DateTimeFormat("sk-SK", {
    month: "long",
    year: "numeric",
  }).format(parseISODate(iso));
}

/* ------------------------------------------------------------------ */
/* Súčty                                                               */
/* ------------------------------------------------------------------ */

export interface Summary {
  totalCents: number;
  spsCents: number;
  woltCents: number;
  boltCents: number;
  parcelCounts: Record<ParcelKind, number>;
  entryCount: number;
}

export function summarize(entries: Entry[]): Summary {
  const summary: Summary = {
    totalCents: 0,
    spsCents: 0,
    woltCents: 0,
    boltCents: 0,
    parcelCounts: { "sps-small": 0, "sps-large": 0, "sps-box": 0 },
    entryCount: entries.length,
  };

  for (const entry of entries) {
    summary.totalCents += entry.amountCents;
    if (entry.kind === "wolt") {
      summary.woltCents += entry.amountCents;
    } else if (entry.kind === "bolt") {
      summary.boltCents += entry.amountCents;
    } else {
      summary.spsCents += entry.amountCents;
      summary.parcelCounts[entry.kind] += 1;
    }
  }

  return summary;
}

export function entriesForDay(entries: Entry[], iso: string): Entry[] {
  return entries.filter((e) => e.date === iso);
}

export function entriesForWeek(entries: Entry[], iso: string): Entry[] {
  const start = startOfWeekISO(iso);
  const end = endOfWeekISO(iso);
  return entries.filter((e) => e.date >= start && e.date <= end);
}

export function entriesForMonth(entries: Entry[], iso: string): Entry[] {
  const key = monthKey(iso);
  return entries.filter((e) => monthKey(e.date) === key);
}

export interface DayTotal {
  date: string;
  summary: Summary;
}

/**
 * História posledných `days` dní končiaca zvoleným dňom
 * (najnovší deň prvý), vrátane dní bez záznamov.
 */
export function recentDays(
  entries: Entry[],
  endISO: string,
  days: number,
): DayTotal[] {
  const result: DayTotal[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(endISO, -i);
    result.push({ date, summary: summarize(entriesForDay(entries, date)) });
  }
  return result;
}

/**
 * Odoberie posledný zapísaný balík danej kategórie z daného dňa.
 * Vráti nové pole záznamov (pôvodné nemení).
 */
export function removeLastParcel(
  entries: Entry[],
  iso: string,
  kind: ParcelKind,
): Entry[] {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].date === iso && entries[i].kind === kind) {
      return [...entries.slice(0, i), ...entries.slice(i + 1)];
    }
  }
  return entries;
}

/* ------------------------------------------------------------------ */
/* Validácia importovanej zálohy                                       */
/* ------------------------------------------------------------------ */

const ENTRY_KINDS: EntryKind[] = [
  "sps-small",
  "sps-large",
  "sps-box",
  "wolt",
  "bolt",
];

function isValidEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    e.id.length > 0 &&
    typeof e.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
    typeof e.kind === "string" &&
    ENTRY_KINDS.includes(e.kind as EntryKind) &&
    typeof e.amountCents === "number" &&
    Number.isInteger(e.amountCents) &&
    e.amountCents >= 0 &&
    typeof e.createdAt === "string"
  );
}

function isValidSettings(value: unknown): value is Settings {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (["smallCents", "largeCents", "boxCents"] as const).every(
    (key) =>
      typeof s[key] === "number" &&
      Number.isInteger(s[key]) &&
      (s[key] as number) >= 0,
  );
}

/**
 * Overí a normalizuje dáta zo zálohy (export JSON) alebo z localStorage.
 * Vráti null, ak dáta nemajú očakávaný tvar.
 */
export function parseAppData(value: unknown): AppData | null {
  if (typeof value !== "object" || value === null) return null;
  const data = value as Record<string, unknown>;
  if (!isValidSettings(data.settings)) return null;
  if (!Array.isArray(data.entries)) return null;
  if (!data.entries.every(isValidEntry)) return null;

  const settings = data.settings as Settings;
  return {
    version: 1,
    settings: {
      smallCents: settings.smallCents,
      largeCents: settings.largeCents,
      boxCents: settings.boxCents,
    },
    entries: (data.entries as Entry[]).map((e) => ({
      id: e.id,
      date: e.date,
      kind: e.kind,
      amountCents: e.amountCents,
      createdAt: e.createdAt,
    })),
  };
}
