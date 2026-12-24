"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  KIND_LABELS,
  PARCEL_LABELS,
  STORAGE_KEY,
  addDaysISO,
  centsToInput,
  emptyData,
  endOfWeekISO,
  entriesForDay,
  entriesForMonth,
  entriesForWeek,
  formatDateSK,
  formatDateShortSK,
  formatEUR,
  formatMonthSK,
  parseAmountToCents,
  parseAppData,
  priceForParcel,
  recentDays,
  removeLastParcel,
  startOfWeekISO,
  summarize,
  todayISO,
  type AppData,
  type Entry,
  type ParcelKind,
} from "@/lib/earnings";

const PARCEL_KINDS: ParcelKind[] = ["sps-small", "sps-large", "sps-box"];

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function Home() {
  const [data, setData] = useState<AppData>(() => emptyData());
  const [loaded, setLoaded] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => todayISO());
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Vstupy pre ručné sumy Wolt / Bolt Food.
  const [woltInput, setWoltInput] = useState("");
  const [boltInput, setBoltInput] = useState("");

  // Vstupy v nastaveniach (text, aby šla zadať desatinná čiarka).
  const [smallInput, setSmallInput] = useState(
    centsToInput(DEFAULT_SETTINGS.smallCents),
  );
  const [largeInput, setLargeInput] = useState(
    centsToInput(DEFAULT_SETTINGS.largeCents),
  );
  const [boxInput, setBoxInput] = useState(
    centsToInput(DEFAULT_SETTINGS.boxCents),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  /* Načítanie z localStorage (len v prehliadači). */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = parseAppData(JSON.parse(raw));
        if (parsed) {
          setData(parsed);
          setSmallInput(centsToInput(parsed.settings.smallCents));
          setLargeInput(centsToInput(parsed.settings.largeCents));
          setBoxInput(centsToInput(parsed.settings.boxCents));
        }
      }
    } catch {
      // Poškodená záloha v localStorage: začni s prázdnymi dátami.
    }
    setLoaded(true);
  }, []);

  /* Ukladanie pri každej zmene (až po prvom načítaní). */
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      setNotice("Nepodarilo sa uložiť dáta do prehliadača.");
    }
  }, [data, loaded]);

  const today = todayISO();
  const isToday = selectedDate === today;

  const dayEntries = useMemo(
    () => entriesForDay(data.entries, selectedDate),
    [data.entries, selectedDate],
  );
  const day = useMemo(() => summarize(dayEntries), [dayEntries]);
  const week = useMemo(
    () => summarize(entriesForWeek(data.entries, selectedDate)),
    [data.entries, selectedDate],
  );
  const month = useMemo(
    () => summarize(entriesForMonth(data.entries, selectedDate)),
    [data.entries, selectedDate],
  );
  const history = useMemo(
    () => recentDays(data.entries, today, 14),
    [data.entries, today],
  );

  const sortedDayEntries = useMemo(
    () =>
      [...dayEntries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [dayEntries],
  );

  function flash(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3000);
  }

  function addParcel(kind: ParcelKind) {
    const entry: Entry = {
      id: newId(),
      date: selectedDate,
      kind,
      amountCents: priceForParcel(data.settings, kind),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, entries: [...prev.entries, entry] }));
  }

  function removeParcel(kind: ParcelKind) {
    setData((prev) => ({
      ...prev,
      entries: removeLastParcel(prev.entries, selectedDate, kind),
    }));
  }

  function addManual(kind: "wolt" | "bolt") {
    const input = kind === "wolt" ? woltInput : boltInput;
    const cents = parseAmountToCents(input);
    if (cents === null || cents <= 0) {
      flash(
        `Zadaj platnú sumu pre ${kind === "wolt" ? "Wolt" : "Bolt Food"}, napríklad 25,50.`,
      );
      return;
    }
    const entry: Entry = {
      id: newId(),
      date: selectedDate,
      kind,
      amountCents: cents,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, entries: [...prev.entries, entry] }));
    if (kind === "wolt") setWoltInput("");
    else setBoltInput("");
  }

  function deleteEntry(id: string) {
    setData((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== id),
    }));
  }

  function saveSettings() {
    const small = parseAmountToCents(smallInput);
    const large = parseAmountToCents(largeInput);
    const box = parseAmountToCents(boxInput);
    if (small === null || large === null || box === null) {
      flash("Skontroluj ceny v nastaveniach, napríklad 1,00.");
      return;
    }
    setData((prev) => ({
      ...prev,
      settings: { smallCents: small, largeCents: large, boxCents: box },
    }));
    setShowSettings(false);
    flash("Ceny SPS sú uložené. Platí pre nové záznamy.");
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kurierske-zarobky-zaloha-${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file: File) {
    try {
      const text = await file.text();
      const parsed = parseAppData(JSON.parse(text));
      if (!parsed) {
        flash("Súbor zálohy nemá správny formát, nič sa nezmenilo.");
        return;
      }
      const confirmed = window.confirm(
        "Import nahradí všetky súčasné dáta v tejto aplikácii. Pokračovať?",
      );
      if (!confirmed) return;
      setData(parsed);
      setSmallInput(centsToInput(parsed.settings.smallCents));
      setLargeInput(centsToInput(parsed.settings.largeCents));
      setBoxInput(centsToInput(parsed.settings.boxCents));
      flash("Záloha bola úspešne importovaná.");
    } catch {
      flash("Súbor zálohy sa nepodarilo prečítať, nič sa nezmenilo.");
    }
  }

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Kuriérske zárobky</h1>
          <p className="subtitle">SPS · Wolt · Bolt Food</p>
        </div>
        <button
          type="button"
          className="iconButton"
          onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
        >
          Nastavenia
        </button>
      </header>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      {showSettings && (
        <section className="card" aria-label="Nastavenia cien SPS">
          <h2>Ceny SPS</h2>
          <p className="hint">
            Zmena ceny platí len pre nové záznamy. Staršie záznamy si
            pamätajú sumu z času zápisu.
          </p>
          <label className="field">
            <span>Malý balík (€)</span>
            <input
              inputMode="decimal"
              value={smallInput}
              onChange={(e) => setSmallInput(e.target.value)}
              placeholder="1,00"
            />
          </label>
          <label className="field">
            <span>Veľký balík (€)</span>
            <input
              inputMode="decimal"
              value={largeInput}
              onChange={(e) => setLargeInput(e.target.value)}
              placeholder="2,50"
            />
          </label>
          <label className="field">
            <span>Doručenie do boxu (€)</span>
            <input
              inputMode="decimal"
              value={boxInput}
              onChange={(e) => setBoxInput(e.target.value)}
              placeholder="0,80"
            />
          </label>
          <button type="button" className="primaryButton" onClick={saveSettings}>
            Uložiť ceny
          </button>

          <h2 className="sectionTitle">Záloha dát</h2>
          <p className="hint">
            Dáta sa ukladajú len v tomto prehliadači na tomto zariadení
            (localStorage), bez synchronizácie. Zálohu si môžeš stiahnuť ako
            JSON a importovať na inom zariadení.
          </p>
          <div className="buttonRow">
            <button type="button" className="secondaryButton" onClick={exportBackup}>
              Export zálohy (JSON)
            </button>
            <button
              type="button"
              className="secondaryButton"
              onClick={() => fileInputRef.current?.click()}
            >
              Import zálohy
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importBackup(file);
                e.target.value = "";
              }}
            />
          </div>
        </section>
      )}

      <nav className="dateNav" aria-label="Prepínanie dní">
        <button
          type="button"
          className="navButton"
          onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))}
          aria-label="Predchádzajúci deň"
        >
          ←
        </button>
        <div className="dateLabel">
          <strong>{isToday ? "Dnes" : formatDateShortSK(selectedDate)}</strong>
          <span>{formatDateSK(selectedDate)}</span>
        </div>
        <button
          type="button"
          className="navButton"
          onClick={() => setSelectedDate(addDaysISO(selectedDate, 1))}
          aria-label="Nasledujúci deň"
        >
          →
        </button>
        {!isToday && (
          <button
            type="button"
            className="todayButton"
            onClick={() => setSelectedDate(today)}
          >
            Dnes
          </button>
        )}
      </nav>

      <section className="card totalCard" aria-label="Denný zárobok">
        <p className="totalLabel">
          {isToday ? "Dnešný zárobok" : "Zárobok za zvolený deň"}
        </p>
        <p className="totalAmount">{formatEUR(day.totalCents)}</p>
        <div className="breakdown">
          <div>
            <span>SPS</span>
            <strong>{formatEUR(day.spsCents)}</strong>
          </div>
          <div>
            <span>Wolt</span>
            <strong>{formatEUR(day.woltCents)}</strong>
          </div>
          <div>
            <span>Bolt Food</span>
            <strong>{formatEUR(day.boltCents)}</strong>
          </div>
        </div>
      </section>

      <section className="card" aria-label="SPS balíky">
        <h2>SPS balíky</h2>
        <p className="hint">Jedným ťuknutím pridaj doručený balík.</p>
        <div className="parcelGrid">
          {PARCEL_KINDS.map((kind) => (
            <div key={kind} className="parcelCard">
              <button
                type="button"
                className="parcelAdd"
                onClick={() => addParcel(kind)}
                aria-label={`Pridať: ${PARCEL_LABELS[kind]}`}
              >
                <span className="parcelName">{PARCEL_LABELS[kind]}</span>
                <span className="parcelPrice">
                  {formatEUR(priceForParcel(data.settings, kind))}
                </span>
                <span className="parcelCount">
                  v tento deň: {day.parcelCounts[kind]} ks
                </span>
                <span className="parcelPlus">+ Pridať</span>
              </button>
              <button
                type="button"
                className="parcelRemove"
                onClick={() => removeParcel(kind)}
                disabled={day.parcelCounts[kind] === 0}
                aria-label={`Odobrať posledný: ${PARCEL_LABELS[kind]}`}
              >
                − Odobrať posledný
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="card" aria-label="Wolt a Bolt Food">
        <h2>Wolt a Bolt Food</h2>
        <p className="hint">
          Sumu môžeš pridať aj viackrát za deň, napríklad po každej zmene.
        </p>

        <div className="manualRow">
          <label className="field grow">
            <span>Wolt (€)</span>
            <input
              inputMode="decimal"
              value={woltInput}
              onChange={(e) => setWoltInput(e.target.value)}
              placeholder="napr. 25,50"
              onKeyDown={(e) => {
                if (e.key === "Enter") addManual("wolt");
              }}
            />
          </label>
          <button
            type="button"
            className="primaryButton manualButton"
            onClick={() => addManual("wolt")}
          >
            Pridať Wolt
          </button>
        </div>

        <div className="manualRow">
          <label className="field grow">
            <span>Bolt Food (€)</span>
            <input
              inputMode="decimal"
              value={boltInput}
              onChange={(e) => setBoltInput(e.target.value)}
              placeholder="napr. 18,00"
              onKeyDown={(e) => {
                if (e.key === "Enter") addManual("bolt");
              }}
            />
          </label>
          <button
            type="button"
            className="primaryButton manualButton"
            onClick={() => addManual("bolt")}
          >
            Pridať Bolt Food
          </button>
        </div>
      </section>

      <section className="summaryGrid" aria-label="Týždenný a mesačný súčet">
        <div className="card summaryCard">
          <h2>Tento týždeň</h2>
          <p className="hint">
            {formatDateShortSK(startOfWeekISO(selectedDate))} –{" "}
            {formatDateShortSK(endOfWeekISO(selectedDate))} (po–ne)
          </p>
          <p className="summaryAmount">{formatEUR(week.totalCents)}</p>
          <p className="summaryBreakdown">
            SPS {formatEUR(week.spsCents)} · Wolt {formatEUR(week.woltCents)}{" "}
            · Bolt Food {formatEUR(week.boltCents)}
          </p>
        </div>
        <div className="card summaryCard">
          <h2>Tento mesiac</h2>
          <p className="hint">{formatMonthSK(selectedDate)}</p>
          <p className="summaryAmount">{formatEUR(month.totalCents)}</p>
          <p className="summaryBreakdown">
            SPS {formatEUR(month.spsCents)} · Wolt {formatEUR(month.woltCents)}{" "}
            · Bolt Food {formatEUR(month.boltCents)}
          </p>
        </div>
      </section>

      <section className="card" aria-label="Záznamy zvoleného dňa">
        <h2>Záznamy dňa</h2>
        {sortedDayEntries.length === 0 ? (
          <p className="hint">Na tento deň zatiaľ nemáš žiadny záznam.</p>
        ) : (
          <ul className="entryList">
            {sortedDayEntries.map((entry) => (
              <li key={entry.id} className="entryItem">
                <span>{KIND_LABELS[entry.kind]}</span>
                <strong>{formatEUR(entry.amountCents)}</strong>
                <button
                  type="button"
                  className="deleteButton"
                  onClick={() => deleteEntry(entry.id)}
                  aria-label={`Zmazať záznam ${KIND_LABELS[entry.kind]} ${formatEUR(entry.amountCents)}`}
                >
                  Zmazať
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-label="História posledných dní">
        <h2>Posledných 14 dní</h2>
        <ul className="historyList">
          {history.map(({ date, summary }) => (
            <li key={date}>
              <button
                type="button"
                className={`historyItem${date === selectedDate ? " active" : ""}`}
                onClick={() => setSelectedDate(date)}
              >
                <span>
                  {date === today ? "Dnes" : formatDateShortSK(date)}
                  <small>
                    SPS {formatEUR(summary.spsCents)} · Wolt{" "}
                    {formatEUR(summary.woltCents)} · Bolt Food{" "}
                    {formatEUR(summary.boltCents)}
                  </small>
                </span>
                <strong>{formatEUR(summary.totalCents)}</strong>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="footer">
        Dáta sa ukladajú len v tomto prehliadači (localStorage). Pred
        vymazaním dát prehliadača alebo výmenou zariadenia si stiahni zálohu
        v nastaveniach.
      </footer>
    </main>
  );
}
