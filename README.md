# Song Club — Hudobný kvíz

Mobilná aplikácia na prípravu a hranie živých hudobných kvízov. Hostiteľ môže kvíz vytvoriť ručne alebo ho importovať z Excelu. Živé miestnosti používajú Firebase Authentication a Realtime Database.

## Príprava kvízu

- **Vytvoriť kvíz ručne**: zadaj názov, pridaj otázky, možnosti a označ správne odpovede. K otázke môžeš pridať kategóriu, čas, poznámku aj údaje o klipe.
- **Importovať XLSX**: vyber hárok „Otázky pre Kahoot“ alebo súbor zo šablóny AhaSlides. Ak sa hlavička nedá spoľahlivo rozpoznať, priraď stĺpce ručne. V náhľade môžeš opraviť, preskočiť alebo obnoviť jednotlivé otázky.
- **Moje kvízy**: otvor a uprav uložené kvízy. Sú uložené len v databáze IndexedDB tohto prehliadača; nesynchronizujú sa medzi zariadeniami. Súbor Excel sa nikam nenahráva.

Odkazy na výsledky vyhľadávania YouTube nie sú klipy. V časti **Hudobná ukážka** vlož priamy odkaz na video YouTube alebo verejný mediálny súbor (na webe používaj HTTPS). Nastav **Začiatok**, **Koniec** a fázu prehrávania. Ak začiatok chýba, použije sa 0 s; bez konca sa použije 15 s od začiatku.

## Živá hra

1. Ulož kvíz a vyber **Nová miestnosť**. Vyber kvíz, kategórie a nastavenie bonusu za rýchlosť.
2. Pošli hráčom odkaz alebo osemmiestny kód. Hráči sa pridajú v čakárni pod prezývkou bez registrácie.
3. Zobraz otázku a samostatne spusti časovač. Hráči môžu odoslať jednu voľbu alebo jednu sadu možností. Hostiteľ môže odpovede uzavrieť alebo odhaliť správnu odpoveď aj pred vypršaním času.
4. Po odhalení sa pripočítajú body. Môžeš zobraziť priebežné poradie, prejsť na ďalšiu otázku alebo ukončiť hru konečným poradím.

Hostiteľ vyberie **Video so zvukom** alebo **Len zvuk**, potom klikne na **Pustiť hráčom**. Tlačidlo **Zastaviť u hráčov** prehrávač skryje a zastaví. Pri voľbe **Počas otázky** sa dá ukážka pustiť pred časovačom aj počas odpovedania; pri voľbe **Po odhalení odpovede** až po odhalení.

Hráči si môžu v aktuálnej hre povoliť automatický pokus o prehratie. Ak prehliadač prehratie zablokuje alebo ho hráč nepovolil, prehrá ukážku ručne. Režim bez obrazu vyžaduje priamy mediálny odkaz; YouTube potrebuje viditeľný prehrávač. YouTube sa načíta len po ručnom zapnutí prehrávača alebo po povolení automatického pokusu a môže zaokrúhliť začiatok na najbližšiu kľúčovú snímku. Ak poskytovateľ nepovolí vložené prehrávanie, otvor zdroj v novej karte; mimo kvízu sa koniec klipu nemusí dodržať.

Obnovenie rovnakej stránky zachová rolu, prezývku aj odoslanú odpoveď, pokiaľ prehliadač zachoval anonymnú reláciu. Hostiteľ môže miestnosť a jej údaje vymazať, vrátane po uplynutí šesťhodinovej platnosti; samotné vypršanie ju sprístupní už len na upratanie hostiteľovi, nezmaže ju automaticky. Kvíz v lokálnej knižnici zostane. Správne odpovede a poznámky sú dostupné len hostiteľovi pred odhalením; poznámka sa pri odhalení zverejní iba na jeho žiadosť.

## Požiadavky

- Node.js 20.19+ (overené s Node 24.14.1)
- npm 10+
- JDK 21+ pre Firebase Emulator Suite

Firebase CLI 15 emulátory s JDK 17 nespustí. Pred spustením over `java -version` a podľa potreby vyber JDK 21+.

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

`.env.example` obsahuje iba demo hodnoty pre emulátory. `.env.local` je ignorovaný Gitom. Emulátorový projekt má ID `demo-family-music-quiz`; jeho `demo-` prefix bráni Firebase CLI v použití reálneho projektu. Pri lokálnej skúške hostiteľa a hráča použi samostatné profily prehliadača (napr. bežné a súkromné okno), nie dve karty s tou istou anonymnou identitou.

## Kontroly

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Testy pravidiel a prehliadača štartujú vlastné emulátory. Zastav bežiace emulátory a vývojový server pred spustením:

```sh
npm run test:rules
npx playwright install chromium
npm run test:e2e
```

Ak už máš Google Chrome, môžeš namiesto inštalácie testovacieho Chromium použiť `QUIZ_TEST_USE_CHROME=1 npm run test:e2e`.

## Závislosti

- React a Vite s TypeScriptom tvoria klientsku aplikáciu.
- `read-excel-file` načítava zošity `.xlsx` v prehliadači. Vitest overuje mapovanie a validáciu otázok.
- Firebase Web SDK inicializuje Firebase Authentication a Realtime Database z premenných `VITE_FIREBASE_*`.
- Firebase CLI je vývojová závislosť potrebná na spustenie lokálnych Authentication, Realtime Database a Hosting emulátorov.

Verzie závislostí sú presne pripnuté a zaznamenané v `package-lock.json`. V prehliadači sa nenačítavajú analytické služby ani externé fonty.

## Ďalšie kroky

Pri väčšej hre over aktuálny limit súbežných pripojení plánu Spark; táto verzia nemá overený záťažový test s 50 hráčmi.

## Statický náhľad na GitHub Pages

V nastaveniach repozitára vyber **Settings → Pages → Build and deployment → Source → GitHub Actions**. Po nahratí zmien do vetvy `main` sa spustí [workflow pre náhľad](.github/workflows/pages.yml). Ak bol prvý beh spustený skôr, spusti workflow znova v časti **Actions**. Výslednú adresu nájdeš v detaile nasadenia.

Statický náhľad nepotrebuje Firebase konfiguráciu. Ručný editor, import a lokálna knižnica fungujú aj bez Firebase.

### Zapnutie živej hry na GitHub Pages

1. Vo [Firebase Console](https://console.firebase.google.com/) vytvor projekt na pláne Spark a v **Project settings → Your apps** zaregistruj webovú aplikáciu. Google Analytics a Firebase Hosting nie sú potrebné.
2. Zapni **Authentication → Sign-in method → Anonymous**. Vytvor **Realtime Database** v režime **Locked mode**, nie **Test mode**. Poznač si presnú URL databázy vrátane jej regiónu.
3. Pred nasadením potvrď konkrétne Firebase Project ID a adresu aplikácie. Pravidlá sa nasadzujú samostatne príkazom `npx firebase deploy --only database --project <project-id>`. Tento príkaz nenasadzuje aplikáciu na Firebase Hosting.
4. V repozitári na GitHube otvor **Settings → Secrets and variables → Actions → Variables** a pridaj tieto premenné:

   | Premenná GitHub Actions | Hodnota z Firebase |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` webovej aplikácie |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` webovej aplikácie |
   | `VITE_FIREBASE_DATABASE_URL` | `databaseURL` z Realtime Database |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` webovej aplikácie |
   | `VITE_FIREBASE_APP_ID` | `appId` webovej aplikácie |

5. Po nastavení pravidiel a premenných spusti **GitHub Pages preview** v časti **Actions**. Workflow pripojí zostavenú aplikáciu k projektu, ale nemení nastavenia Firebase ani jeho pravidlá.

Pri vydaní verzie s prehrávaním klipov najprv nasaď nové databázové pravidlá (krok 3), až potom zverejni frontend. Pravidlá naďalej podporujú aj kvízy bez klipov.

Tieto hodnoty sú verejnou konfiguráciou webového klienta a po zostavení sú viditeľné v prehliadači. Nikdy sem nevkladaj prihlasovacie tokeny ani kľúče účtu služby. Pri lokálnom vývoji používaj demo konfiguráciu a emulátory.
