# Kuriérske zárobky

Jednoduchá mobilná aplikácia pre kuriéra na evidenciu a výpočet zárobkov
z troch zdrojov: **SPS** (balíky), **Wolt** a **Bolt Food**.

## Čo aplikácia robí

- **Nastavenia cien SPS** – cena za malý balík, veľký balík a doručenie do
  boxu. Predvolené hodnoty sú 1,00 € / 2,50 € / 0,80 € a dajú sa kedykoľvek
  zmeniť. Zmena ceny platí len pre nové záznamy; staršie záznamy si pamätajú
  sumu z času zápisu.
- **Pridanie balíka jedným ťuknutím** – veľké tlačidlá pre malý balík, veľký
  balík a box, vrátane počtu kusov za zvolený deň. Omyl sa dá opraviť
  tlačidlom „Odobrať posledný“ pri danej kategórii.
- **Ručné sumy pre Wolt a Bolt Food** – sumu môžeš pridať aj viackrát za deň
  (napríklad po každej zmene). Jednotlivé záznamy sa dajú zmazať v zozname
  „Záznamy dňa“.
- **Prehľady** – denný zárobok s rozdelením SPS / Wolt / Bolt Food, týždenný
  súčet (pondelok–nedeľa), mesačný súčet, prepínanie dní
  (predchádzajúci/nasledujúci deň, návrat na dnes) a história posledných
  14 dní.
- Sumy sa interne počítajú v centoch a zobrazujú sa slovensky, napríklad
  `4,30 €`. Pri zadávaní môžeš použiť desatinnú čiarku aj bodku (`25,50`
  aj `25.50`).

## Ukladanie dát a jeho limitácia

Aplikácia nemá databázu ani používateľské účty. Všetky dáta (nastavenia
a záznamy) sa ukladajú do **localStorage prehliadača** na danom zariadení.

To znamená:

- dáta sú dostupné len v tom istom prehliadači na tom istom zariadení,
- **nesynchronizujú sa** medzi telefónom, počítačom ani inými prehliadačmi,
- vymazanie dát prehliadača (cache/localStorage) dáta zmaže.

### Záloha a prenos dát

V nastaveniach aplikácie nájdeš:

- **Export zálohy (JSON)** – stiahne súbor
  `kurierske-zarobky-zaloha-YYYY-MM-DD.json` so všetkými dátami,
- **Import zálohy** – načíta takýto súbor a po potvrdení ním nahradí
  súčasné dáta. Takto si dáta prenesieš na iné zariadenie alebo ich obnovíš
  po vymazaní prehliadača. Zálohu si rob pravidelne.

## Lokálne spustenie

Potrebuješ Node.js (odporúčané 20+) a npm.

```bash
npm install
npm run dev
```

Aplikácia potom beží na <http://localhost:3000>.

Ďalšie príkazy:

```bash
npm test          # testy logiky súčtov (deň / týždeň / mesiac)
npm run typecheck # kontrola TypeScript typov
npm run build     # produkčný build
npm start         # spustenie produkčného buildu
```

## Nasadenie na Vercel

Projekt je pripravený na nasadenie bez ďalšej konfigurácie (Next.js,
žiadne premenné prostredia ani tajomstvá netreba nastavovať).

### Cez GitHub (odporúčané)

1. Nahraj repozitár na GitHub.
2. Na [vercel.com](https://vercel.com) zvoľ **Add New → Project** a importuj
   repozitár z GitHubu.
3. Framework Preset nechaj **Next.js**, ostatné nastavenia predvolené.
4. Klikni **Deploy**. Každý ďalší push na hlavnú vetvu potom nasadí novú
   verziu automaticky.

### Cez Vercel CLI

```bash
npm i -g vercel
vercel        # prvý deploy (preview)
vercel --prod # produkčný deploy
```

## Technológie a štruktúra

- Next.js (App Router) + TypeScript, bez externej databázy.
- `app/page.tsx` – používateľské rozhranie (mobile-first, po slovensky).
- `app/globals.css` – štýly.
- `lib/earnings.ts` – čistá logika: súčty za deň/týždeň/mesiac, formátovanie
  a parsovanie súm, validácia zálohy.
- `tests/earnings.test.mjs` – testy logiky (`npm test`).
