# Open E-lab installeren

Je kan Open E-lab op vier manieren draaien: om uit te proberen (demomodus), via Docker op een eigen server, op Vercel/Coolify, of via Firebase App Hosting.

> **Ben je ICT-coördinator en zoek je een nog eenvoudigere 100% zelf-gehoste versie zonder Firebase (bv. met Microsoft 365 / Smartschool en lokale opslag)?** Lees dan ook [docs/ZELF_HOSTEN_ONDERZOEK.md](ZELF_HOSTEN_ONDERZOEK.md).

---

## 1. Snel uitproberen (demomodus)

Zonder configuratie draait Open E-lab direct in demomodus. Alle gegevens blijven lokaal in de browser, met voorbeeldmateriaal erbij.

### Met Node.js (20+)

```bash
npm install
npm run dev
```

### Met Docker Compose

```bash
docker compose up -d --build
```

Ga naar <http://localhost:3000/aanmelden> en kies **Bekijk als leraar** (de demoleraar is meteen ook beheerder, dus `/beheer` werkt direct).

---

## 2. Firebase-project opzetten (voor gedeelde schoolomgeving)

Voor gedeeld materiaal over toestellen, live-sessies op het digibord en Google-aanmelding heeft de huidige versie een Firebase-project nodig:

1. Maak een nieuw project aan in de [Firebase-console](https://console.firebase.google.com) (kies bij Firestore een Europese regio zoals `eur3` of `europe-west1`).
2. **Authentication:** zet de aanmeldmethode **Google** aan. Voeg onder *Settings > Authorized domains* het domein toe waarop Open E-lab draait (bv. `lab.jouwschool.be`).
3. **Firestore Database:** maak de standaarddatabank `(default)` aan in productiemodus.
4. **Storage** *(optioneel, voor eigen foto's en audio bij quizvragen)*: maak de standaardbucket aan.
5. **Web-app registreren:** ga naar *Projectinstellingen > Je apps > Web-app toevoegen* en kopieer `apiKey`, `authDomain`, `projectId`, `appId` en (optioneel) `storageBucket` naar `.env.local` (zie `.env.example`).
6. **Beveiligingsregels en indexen uitrollen:**

   ```bash
   npx firebase login
   npx firebase use <jouw-project-id>
   npx firebase deploy --only firestore,storage
   ```

---

## 3. De eerste beheerder aanmaken

Beheerders staan in Firestore in de collectie `beheerders`, zodat niemand zichzelf via de app beheerder kan maken.

1. Open Firestore in de Firebase-console.
2. Maak een collectie `beheerders`.
3. Maak een document met als **Document ID** het e-mailadres van de eerste beheerder, **volledig in kleine letters** (bv. `ict@jouwschool.be`). Een leeg document (of één veld zoals `sinds: "2026-11-22"`) volstaat.

Een beheerder mag altijd aanmelden als leraar, ook voordat de schooldomeinen ingesteld zijn.

Volgende beheerders voeg je toe in de app zelf, onder **Beheer > Beheerders**. Daar haal je ze ook weer weg; jezelf weghalen kan niet, zodat er altijd een beheerder overblijft.

---

## 4. Huisstijl en toegang instellen in de app

Meld je aan met het beheerder-account en klik op het **tandwiel (Beheer)** rechtsboven (`/beheer`):

1. **Huisstijl:** vul de naam van de app, de naam van je school, je logo en je schoolkleur in.
2. **Toegang:**
   - **E-maildomeinen van leraren:** bv. `jouwschool.be`
   - **E-maildomeinen van cursisten:** bv. `leerlingen.jouwschool.be`, of `*` voor elk Google-account.
   - **Patroon voor cursistenaccounts** *(optioneel)*: nodig als leraren en leerlingen hetzelfde domein delen (bv. `s[0-9]+@jouwschool[.]be`).
3. Klik op **Bewaren**. De instellingen en toegangsregels gelden direct voor iedereen (ook in `firestore.rules` en `storage.rules`).

---

## 5. Online zetten (hosting)

Elke host die Next.js (Node.js) draait werkt.

### Optie A — Eigen server / VPS / NAS met Docker Compose

1. Kopieer `.env.example` naar `.env` en vul de `NEXT_PUBLIC_FIREBASE_*`-waarden in.
2. Bouw en start de container:

   ```bash
   docker compose up -d --build
   ```

3. Zet een reverse proxy met HTTPS (bv. Caddy, Nginx Proxy Manager of Traefik) voor poort `3000`.

### Optie B — Vercel of Coolify

1. Koppel je fork van `openelab` aan Vercel of Coolify.
2. Vul de `NEXT_PUBLIC_FIREBASE_*`-omgevingsvariabelen in.
3. Deploy. Vergeet niet het toegekende domein toe te voegen onder *Firebase Authentication > Settings > Authorized domains*.

### Optie C — Firebase App Hosting

1. Vul de waarden in `apphosting.yaml` in.
2. Maak een backend aan en rol uit:

   ```bash
   npx firebase apphosting:backends:create
   ```

---

## 6. Spraak aanzetten (optioneel)

Voor *Inlezen* en *Audio naar tekst* (via OpenAI Whisper) is een OpenAI API-sleutel nodig:

- **Eenvoudigste manier (Docker / Vercel / Coolify):** zet `OPENAI_API_KEY=sk-...` als omgevingsvariabele op de server.
- **Via Beheer > Spraak in de app:**
  - Op **Firebase App Hosting** werkt dit automatisch met de standaardidentiteit van de backend (rol *Cloud Datastore User*).
  - Op **Docker / Vercel / eigen server** geef je een serviceaccount-JSON (rol *Cloud Datastore User*) mee via `FIREBASE_SERVICE_ACCOUNT`.

---

## 7. Back-up maken

Met het bijgeleverde script maak je een lokale JSON-back-up van alle oefeningen, mappen, deelcodes, exit tickets en anonieme quizresultaten:

```bash
FIREBASE_PROJECT_ID=<jouw-project-id> node scripts/backup/oefeningen.mjs
```

De back-up komt in `backups/<datum-tijd>/` (staat in `.gitignore` zodat cursistantwoorden nooit in git belanden).

---

## 8. Bijwerken naar versie 2.0

Versie 2.0 voegt een lichte lijst toe: naast elke oefening staat een regel zonder de vragen en antwoorden in de verzameling `overzicht`. De bibliotheek, de startpagina en de mappen lezen die lijst. De nieuwe regels geven een lijst van volledige oefeningen alleen nog aan de maker. Wie niet aangemeld is, kan geen lijst meer opvragen.

Draait jouw school al versie 1? Werk dan bij in deze volgorde. Zo blijft de bibliotheek op elk moment gevuld.

1. **Maak een back-up** (zie stap 7).
2. **Vul het overzicht aan** voor het materiaal dat er al staat. Zonder `--schrijf` toont het script alleen wat het zou doen:

   ```bash
   FIREBASE_PROJECT_ID=<jouw-project-id> node scripts/overzicht/aanvullen.mjs
   FIREBASE_PROJECT_ID=<jouw-project-id> node scripts/overzicht/aanvullen.mjs --schrijf
   ```

3. **Rol de nieuwe app uit** (zie stap 5).
4. **Rol de nieuwe regels uit:**

   ```bash
   npx firebase deploy --only firestore:rules
   ```

5. **Draai het aanvulscript nog één keer** met `--schrijf`. Zo krijgt ook materiaal dat een leraar tussen stap 2 en stap 3 maakte, zijn regel.

Het script mag je zo vaak draaien als je wil: een regel die al klopt, blijft staan.

Wat verandert er voor gebruikers?

- Een cursist ziet op de startpagina geen lijst van gedeeld materiaal meer. Hij opent een oefening of map met de code of QR-code van de leraar.
- De bibliotheek is er alleen voor leraren.
- In de demomodus (zonder Firebase) zet de browser het voorbeeldmateriaal één keer opnieuw klaar.

## 9. Bijwerken naar versie 2.1

Vanaf versie 2.1 blijft een live-sessie 30 dagen staan. Daarna wist Firestore de sessie en alles wat cursisten erin instuurden: antwoorden, bijnamen, bordkaartjes en tekeningen. Elk van die documenten draagt daarvoor een veld `vervalt`. De nieuwe regels laten in een sessie niets meer toe zonder die vervaldatum.

Een nieuwe installatie hoeft niets extra te doen: stap 2 zet de regels en het vervalbeleid meteen goed.

Draait jouw school al versie 2.0? Werk dan bij in deze volgorde, bij voorkeur buiten de lesuren:

1. **Rol de nieuwe app uit** (zie stap 5). Laat open tabbladen op het digibord en op toestellen herladen.
2. **Rol de regels en het vervalbeleid uit:**

   ```bash
   npx firebase deploy --only firestore
   ```

   Dit zet het vervalbeleid aan uit `firestore.indexes.json`. Het kan enkele minuten duren voor Firebase het beleid als actief toont.

3. **Ruim de sessies van vroeger op.** Die hebben nog geen vervaldatum en blijven anders staan. Zonder `--schrijf` toont het script alleen wat het zou doen:

   ```bash
   FIREBASE_PROJECT_ID=<jouw-project-id> node scripts/sessies/opruimen.mjs
   FIREBASE_PROJECT_ID=<jouw-project-id> node scripts/sessies/opruimen.mjs --schrijf
   ```

   Het script wist sessies die ouder zijn dan 30 dagen. Jongere sessies krijgen een vervaldatum: de startdatum plus 30 dagen.

Goed om te weten:

- Firestore wist een vervallen document niet op de seconde, wel binnen ongeveer een dag.
- Een leraar vindt een sessie dus nog 30 dagen terug bij zijn eerdere sessies. Wie resultaten langer wil houden, exporteert ze voor die tijd.
- Oefeningen, mappen en herhalingen vervallen niet.
- In de demomodus (zonder Firebase) ruimt de browser vervallen sessies op bij het opstarten.

## 10. Bijwerken naar versie 2.2

Versie 2.2 brengt vijf functies voor leraren:

- **Vakgroepen:** een leraar deelt materiaal met een groep collega's in plaats van met de hele school (pagina Vakgroepen, via de bibliotheek).
- **Kopie uit een organisatiemap:** een eigen, privé kopie van één oefening of van de hele map.
- **Klaslijst en digibord op het account:** ze volgen de leraar naar elk toestel.
- **Herhalen voor elke werkvorm** met vraag en antwoord, niet alleen flashcards en woorden.
- **Bewaren als bestand en inlezen:** materiaal en mappen als `.json`-bestand, om te bewaren of door te geven.

Draait jouw school al versie 2.1? Rol dan **eerst de regels** uit en daarna de app. Zonder de nieuwe regels mislukt delen met een vakgroep en het bewaren van de klaslijst en het digibord.

1. **Rol de nieuwe regels uit:**

   ```bash
   npx firebase deploy --only firestore:rules
   ```

2. **Rol de nieuwe app uit** (zie stap 5).

Er is geen script nodig: bestaand materiaal blijft zoals het is.

Goed om te weten:

- Een leraar voegt een collega aan een vakgroep toe met het adres waarmee die zich aanmeldt. Het adres moet op een domein voor leraren zitten (Beheer > Toegang).
- Een klaslijst of digibord dat al in de browser stond, gaat mee naar het account zodra de leraar aangemeld is.
- Een bestand uit Open E-lab bevat alleen het materiaal zelf, geen resultaten van cursisten. Wat je inleest, komt binnen als privé materiaal.

## 11. De schrijfopdracht: bewaartermijn en samenvatting

Schrijfwerk van cursisten blijft niet voorgoed staan. Elk werk draagt een veld `vervalt`: 180 dagen nadat de cursist er het laatst aan schreef, wist Firestore de tekst, het logboek en het gesprek met de schrijfassistent. De nieuwe regels weigeren schrijfwerk zonder die vervaldatum.

Een nieuwe installatie hoeft niets extra te doen. Gebruikt jouw school de schrijfopdracht al? Rol dan de app, de regels en het vervalbeleid kort na elkaar uit, bij voorkeur buiten de lesuren:

1. **Rol de nieuwe app uit** (zie stap 5).
2. **Rol de regels en het vervalbeleid uit:**

   ```bash
   npx firebase deploy --only firestore
   ```

Goed om te weten:

- Schrijfwerk van vroeger heeft nog geen vervaldatum. Het blijft staan tot de cursist het opnieuw bewaart of de leraar het wist.
- Met een sleutel van OpenAI (Beheer > OpenAI) en de schakelaar Schrijfassistent aan, kan een leraar één cursist of de hele klas laten samenvatten. De namen van cursisten gaan daarbij niet naar OpenAI, en de samenvatting wordt niet bewaard.

## 12. Bijwerken naar versie 2.3

Versie 2.3 brengt:

- **Testers:** wat uit staat, kan openstaan voor enkele collega's of een proefklas.
- **Moodle-koppeling via LTI 1.3** en oefeningen **op punten**, met de score in het cijferboek.
- **Woordrace:** woorden leren in levels, op een circuit in 3D.
- **Mijn oefeningen** en **Zelf maken** voor aangemelde cursisten.
- **Foto's bij begrippen**, en woorden met een gedeelde vertaling tellen allebei goed.

Draait jouw school al een vorige versie? Rol dan **eerst de regels** uit en daarna de app. Zonder de nieuwe regels mislukt bewaren in Beheer, en kunnen cursisten niets op hun account bewaren.

1. **Rol de regels en het vervalbeleid uit:**

   ```bash
   npx firebase deploy --only firestore
   ```

2. **Rol de nieuwe app uit** (zie stap 5). Er zijn nieuwe pakketten: draai je zonder Docker, doe dan eerst `npm ci`.

Er is geen script nodig: bestaand materiaal blijft zoals het is.

Goed om te weten:

- De nieuwe werkvormen en functies staan meteen aan. Wil je ze eerst uitproberen, zet ze dan uit onder Beheer en open ze voor testers.
- De Moodle-koppeling blijft uit tot je de omgevingsvariabelen invult. Zie [MOODLE_KOPPELING.md](MOODLE_KOPPELING.md).

## 13. Bijwerken naar versie 2.3.1

Versie 2.3.1 is een onderhoudsversie. Ze brengt geen nieuwe functies:

- **Next.js 15.5.31.** Oudere versies van Next.js 15 hebben bekende, ernstige lekken. Werk daarom snel bij.
- **Strengere regels** voor wat cursisten insturen. Een exit ticket komt alleen nog bij een exit ticket dat bestaat, een quizresultaat alleen bij een quiz of leestekst, en beide blijven klein. Herhalingen en de stand van een Woordrace bewaart alleen wie bij jouw school een rol heeft.
- **Woordtrainer, Typen:** alleen het gevraagde woord telt nog als juist, niet de betekenis die op het scherm staat.

De volgorde maakt deze keer niet uit: de vorige app werkt met de nieuwe regels en omgekeerd.

1. **Rol de regels uit:**

   ```bash
   npx firebase deploy --only firestore:rules
   ```

2. **Rol de nieuwe app uit** (zie stap 5). Draai je zonder Docker, doe dan eerst `npm ci`.

Er is geen script nodig: bestaand materiaal blijft zoals het is.
