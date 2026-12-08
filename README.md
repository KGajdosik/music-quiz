# Song Club — Hudobný kvíz

Mobilná aplikácia na prípravu a hranie živých hudobných kvízov. Hostiteľ môže kvíz vytvoriť ručne alebo ho importovať z Excelu. Živé miestnosti používajú Firebase Authentication a Realtime Database.

## Príprava kvízu

Logo **Song Club** ťa vždy vráti na úvodný prehľad. Pred odchodom z editora si ulož rozpracovaný kvíz.

- **Vytvoriť kvíz ručne**: zadaj názov, pridaj otázky, možnosti a označ správne odpovede. K otázke môžeš pridať kategóriu, čas, poznámku aj údaje o klipe.
- **Importovať XLSX**: vyber hárok „Otázky pre Kahoot“ alebo súbor zo šablóny AhaSlides. Ak sa hlavička nedá spoľahlivo rozpoznať, priraď stĺpce ručne. V náhľade môžeš opraviť, preskočiť alebo obnoviť jednotlivé otázky.
- **Moje kvízy**: otvor uložený kvíz a pri príslušnej otázke klikni na **Odstrániť otázku**. Odstránenie potvrď a klikni na **Uložiť kvíz**. Kvíz musí obsahovať aspoň jednu otázku. Kvízy sú uložené len v databáze IndexedDB tohto prehliadača; nesynchronizujú sa medzi zariadeniami. Súbor Excel sa nikam nenahráva.

V časti **Hudobná ukážka** vlož verejný priamy odkaz na mediálny súbor (používaj HTTPS) alebo video YouTube. YouTube je dostupný iba po odhalení; platí to aj pre staré uložené kvízy. Odkazy na výsledky vyhľadávania YouTube nie sú klipy. Nastav **Začiatok**, **Koniec** a fázu prehrávania. Ak chceš ukážku v oboch fázach, nastav prvú na **Počas otázky** a vyber **Pridať ukážku po odhalení**. Editor skopíruje pôvodný odkaz a časy; v druhej ukážke ich môžeš nezávisle zmeniť. Ak začiatok chýba, použije sa 0 s; bez konca sa použije 15 s od začiatku.

Ak je nakonfigurované Supabase úložisko, pri každej ukážke (aj po odhalení) vyber **Video**, aby sa zobrazilo **Nahrať video súbor** (MP4 alebo WebM). Možnosť **Nahrať zvukový súbor** (MP3, WAV, M4A alebo OGG) zostáva dostupná a prepne ukážku na **Zvuk**. Limit je 10 MB na súbor. Pre čo najlepšiu kompatibilitu na telefónoch použi MP4 s obrazom H.264 a zvukom AAC. Schválený hostiteľ otvorí prihlasovací e-mailový odkaz v novej karte toho istého prehliadača, aby nezatvoril rozpracovaný editor. Nahraný súbor má náhodný názov; jeho verejný odkaz sa doplní do editora. Hráči nepotrebujú Supabase účet. Nahraj iba súbory, ktoré smieš zdieľať. Odstránenie klipu z kvízu nemaže súbor zo Storage; nepoužívané súbory môže správca odstrániť v Supabase Dashboarde.

## Živá hra

1. Ulož kvíz a vyber **Nová miestnosť**. Vyber kvíz, kategórie a nastavenie bonusu za rýchlosť.
2. Pošli hráčom odkaz alebo osemmiestny kód. Pri premietaní stačí zobraziť hostiteľskú čakáreň: hráči naskenujú QR kód fotoaparátom v mobile a pridajú sa pod prezývkou bez registrácie.
3. Klikni na **Spustiť kvíz**. Noví hráči sa už nepripoja, ale otázka ani možnosti sa ešte nezobrazia. Prvú otázku zobrazí obom stranám až spustenie časovača, samostatne alebo spolu s ukážkou.
4. Po každom odhalení sa pripočítajú body a hostiteľ hneď uvidí prvých troch hráčov na stupňoch víťazov. Hráč na svojom zariadení vidí len vlastné body a umiestnenie, aj na konci hry. Pri remíze sa zobrazí rovnaké miesto. Tlačidlom **Ďalšia otázka a časovač** zobrazíš ďalšiu otázku a spustíš odpovedanie. Ak má ukážku na prehratie počas otázky, môžeš ju najprv otvoriť cez **Pripraviť ďalšiu otázku**.

Fialové tlačidlo **Zobraziť poradie** (pri prechode medzi kolami **Poradie po kole**) zobrazí stupne víťazov a pod nimi riadky s umiestnením, menom a bodmi ostatných hráčov. Tieto riadky sú viditeľné iba po otvorení priebežného poradia.

Po odhalení vidí hostiteľ pod každou možnosťou počet hlasov, aj keď je nulový. Pri otázke s viacerými odpoveďami sa hráč započíta do každej možnosti, ktorú odoslal.

Na obrazovke hráča má každá možnosť vlastnú farbu a písmeno A–H. Pri otázke s jednou správnou možnosťou ťuknutie odpoveď hneď odošle a uzamkne. Pri otázke s viacerými správnymi možnosťami hráč najprv vyberie celú sadu a potom ju potvrdí. Výber označí fajka, správnosť až po odhalení text „✓ správne“.

Pri hre na spoločnej obrazovke hostiteľ použije **Ukážka na tomto zariadení → Prehrať ukážku**. Klip sa prehrá len na jeho zariadení, v nastavenom rozsahu a fáze. Až po odhalení sa správne možnosti vrátane označenia **✓ správne** zvýraznia zelenou a zobrazí sa text poznámky. Hráči sa aj pri spoločnej obrazovke pripájajú a odpovedajú cez svoje zariadenia.

Pri hre na diaľku hostiteľ vyberie **Video so zvukom** alebo **Len zvuk**, potom klikne na **Pustiť hráčom**. Táto voľba nespustí prehrávanie u hostiteľa; **Zastaviť u hráčov** nezastaví jeho lokálnu ukážku. Pri voľbe **Počas otázky** sa dá ukážka pustiť pred časovačom aj počas odpovedania; pri voľbe **Po odhalení odpovede** až po odhalení.

Ak má otázka ukážku po odhalení, použi **Odhaliť odpoveď a prehrať ukážku tu** pre zariadenie hostiteľa alebo **Odhaliť odpoveď a pustiť ukážku hráčom** pre ich zariadenia. Ak prehliadač automatické prehratie nepovolí, ukážku možno spustiť ručne. Samostatné **Odhaliť odpoveď** ukážku nespustí.

Hráči si môžu v aktuálnej hre povoliť automatický pokus o prehratie. Ak prehliadač prehratie zablokuje alebo ho hráč nepovolil, prehrá ukážku ručne. Režim bez obrazu vyžaduje priamy mediálny odkaz; YouTube potrebuje viditeľný prehrávač. YouTube sa načíta len po ručnom zapnutí prehrávača alebo po povolení automatického pokusu a môže zaokrúhliť začiatok na najbližšiu kľúčovú snímku. Ak poskytovateľ nepovolí vložené prehrávanie, otvor zdroj v novej karte; mimo kvízu sa koniec klipu nemusí dodržať.

Pri ukážke nastavenej na **Počas otázky** môže hostiteľ zvoliť **Spustiť časovač a prehrať tu** alebo **Spustiť časovač a pustiť hráčom**. V druhom prípade časovač beží aj hráčom, ktorí ešte musia ručne spustiť prehrávanie. Ak majú klip najprv celý vypočuť, spusti ukážku a časovač oddelene.

Pri ďalšej otázke s takouto ukážkou sú dostupné aj voľby **Ďalšia otázka a časovač – prehrať tu** a **Ďalšia otázka a časovač – pustiť hráčom**. Druhá voľba použije režim zvuku alebo videa uložený v otázke. Ak ho chceš pred spustením zmeniť, použi **Pripraviť ďalšiu otázku**.

Obnovenie rovnakej stránky zachová rolu, prezývku aj odoslanú odpoveď, pokiaľ prehliadač zachoval anonymnú reláciu. Hostiteľ môže miestnosť a jej údaje vymazať, vrátane po uplynutí šesťhodinovej platnosti; samotné vypršanie ju sprístupní už len na upratanie hostiteľovi, nezmaže ju automaticky. Kvíz v lokálnej knižnici zostane. Databázový prístup k správnym odpovediam a poznámkam má pred odhalením len hostiteľ; poznámka sa pri odhalení zverejní na zariadeniach hráčov iba na jeho žiadosť.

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
- Supabase JS SDK používa editor na voliteľné prihlasovanie hostiteľa a nahrávanie zvuku do Supabase Storage.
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

### Voliteľné nahrávanie zvuku a videa cez Supabase

1. V samostatnom Supabase projekte vytvor verejný bucket `quiz-audio` alebo použi existujúci. Nastav limit 10 MB a v zozname povolených MIME typov ponechaj `audio/*` a pridaj `video/mp4` a `video/webm`. Nepovoľ anonymné pridávanie, prepisovanie ani mazanie súborov. V pravidle Storage povoľ `INSERT` na `storage.objects` iba pre tento bucket a zoznam schválených `auth.uid()`.
2. Pozvi schválené účty cez **Authentication → Users** a vypni verejnú registráciu aj anonymné prihlasovanie v Supabase. V **Authentication → URL Configuration** nastav **Site URL** a povolený redirect na presnú adresu aplikácie vrátane koncovej lomky. Pre lokálnu skúšku použi oddelený testovací projekt a príslušnú lokálnu adresu.
3. V **GitHub Actions → Variables** nastav `VITE_SUPABASE_URL` a `VITE_SUPABASE_PUBLISHABLE_KEY` (verejný kľúč začínajúci `sb_publishable_`). Ak premenné chýbajú, editor ponúka priame odkazy bez nahrávania. Supabase Data API aplikácia nepoužíva. Nikdy nezadávaj service-role alebo secret kľúč.

Predvolená e-mailová služba Supabase doručuje iba na adresy členov tímu projektu. Pozvanie používateľa v **Authentication → Users** ho nepridáva do tímu. Pre ostatných schválených hostiteľov nastav [vlastné SMTP](https://supabase.com/docs/guides/auth/auth-smtp) bez udeľovania administrátorského prístupu.
