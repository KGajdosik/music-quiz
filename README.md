# Song Club — Rodinný hudobný kvíz

Mobilný základ pre rodinný hudobný kvíz hraný cez internet. Hostiteľ a hráči majú oddelené úvodné obrazovky; tento foundation krok zatiaľ neobsahuje import XLSX, miestnosti ani samotnú hru.

## Požiadavky

- Node.js 20.19+ (overené s Node 24.14.1)
- npm 10+
- JDK 21+ pre Firebase Emulator Suite

Aktuálne prostredie má JDK 17. Firebase CLI 15 už s touto verziou emulátory nespustí; pred spustením `npm run emulators` treba nainštalovať alebo vybrať JDK 21+.

## Lokálne spustenie

V koreňovom priečinku projektu:

```sh
npm install
cp .env.example .env.local
```

V prvom termináli spusti lokálne Firebase emulátory:

```sh
npm run emulators
```

V druhom termináli spusti vývojový server:

```sh
npm run dev
```

Vite vypíše lokálnu adresu, zvyčajne `http://localhost:5173`. Firebase Emulator UI je na `http://127.0.0.1:4000` a lokálny Hosting emulator na `http://127.0.0.1:5000`.

`.env.example` obsahuje iba demo hodnoty pre emulátory. `.env.local` je ignorovaný Gitom. Emulátorový projekt má ID `demo-family-music-quiz`; jeho `demo-` prefix bráni Firebase CLI v použití reálneho projektu. Databázové pravidlá sú zatiaľ zámerne uzavreté a budú doplnené spolu s bezpečným modelom miestností.

## Kontroly

```sh
npm run typecheck
npm run lint
npm run build
```

## Závislosti

- React a Vite s TypeScriptom tvoria klientsku aplikáciu.
- Firebase Web SDK inicializuje Firebase Authentication a Realtime Database z premenných `VITE_FIREBASE_*`.
- Firebase CLI je vývojová závislosť potrebná na spustenie lokálnych Authentication, Realtime Database a Hosting emulátorov.

Verzie závislostí sú presne pripnuté a zaznamenané v `package-lock.json`. V prehliadači sa nenačítavajú analytické služby ani externé fonty.

## Ďalšie kroky

Najbližší krok je XLSX import v prehliadači s náhľadom a validáciou. Pred nasadením na Firebase treba zvoliť Firebase projekt a výslovne potvrdiť cieľový projekt aj Hosting URL.

## Statický náhľad na GitHub Pages

V nastaveniach repozitára vyber **Settings → Pages → Build and deployment → Source → GitHub Actions**. Po nahratí zmien do vetvy `main` sa spustí [workflow pre náhľad](.github/workflows/pages.yml). Ak bol prvý beh spustený skôr, spusti workflow znova v časti **Actions**. Výslednú adresu nájdeš v detaile nasadenia.

Náhľad nepotrebuje Firebase konfiguráciu ani tajné premenné. Zobrazuje iba obrazovky hostiteľa a hráča; import, miestnosti ani hra v ňom zatiaľ nefungujú.
