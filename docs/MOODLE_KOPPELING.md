# Open E-lab in Moodle

Er zijn drie manieren om materiaal uit Open E-lab in een Moodle-cursus te zetten, van eenvoudig naar volledig.

| Manier | Wat de leraar doet | Wat de cursist merkt | Nodig |
|---|---|---|---|
| Link | de link van een oefening of map als url-activiteit plakken | Open E-lab opent in een venster | niets |
| Insluiten | de insluitcode uit het deelvenster in een pagina plakken | de oefening staat in de cursus | niets |
| LTI 1.3 | in Moodle *Activiteit of bron toevoegen* kiezen en het materiaal aanklikken | meteen aangemeld; een score kan naar het cijferboek | Firebase en een eenmalige registratie |

## Insluiten

Open bij een oefening of map het deelvenster en kopieer de code onder **In Moodle plaatsen**. Plak ze in Moodle via de knop *HTML* van de editor.

Staat Open E-lab in een iframe, dan verdwijnen de kop- en voettekst. Aanmelden met Google lukt niet binnen een iframe. Wie ingesloten oefent zonder aanmelding, krijgt daarom bij het herhalen een link naar een eigen tabblad.

Vul je `MOODLE_URL` in, dan mogen alleen Open E-lab zelf en die Moodle de app nog insluiten (`Content-Security-Policy: frame-ancestors`). Next.js legt dat vast bij het bouwen: zet de waarde dus ook in de bouwomgeving. Zonder `MOODLE_URL` is er geen beperking.

## LTI 1.3 met Deep Linking

Moodle is het platform, Open E-lab de tool. De leraar kiest in Moodle zijn materiaal in een keuzevenster van Open E-lab. De cursist opent de activiteit en is meteen aangemeld.

**Vertrouw je Moodle.** Open E-lab herkent mensen aan het e-mailadres dat Moodle doorgeeft, ook beheerders. Koppel alleen een Moodle die je school zelf beheert, en waarin gebruikers hun e-mailadres niet vrij kunnen wijzigen. Wie via Moodle binnenkomt, moet ook volgens **Beheer > Toegang** toegang hebben; de rol komt uit het e-mailadres, niet uit Moodle.

### Instellen

1. **Maak een eigen sleutel.** Bewaar ze als geheim op de server, nooit in git.

   ```bash
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out lti.pem
   ```

2. **Geef de server toegang tot Firebase.**
   - Op Firebase App Hosting: geef het serviceaccount van de backend de rol *Service Account Token Creator* op zichzelf, en zet de IAM Service Account Credentials API aan.
   - Op Docker, Vercel of een eigen server: zet een serviceaccount-JSON in `FIREBASE_SERVICE_ACCOUNT`, met de rollen *Cloud Datastore User* en *Firebase Authentication Admin*.
3. **Rol het vervalbeleid uit** (`npx firebase deploy --only firestore`). Het ruimt de eenmalige codes van elke lancering op (`ltiNonces`).
4. **Vul de omgevingsvariabelen in:** `MOODLE_URL`, `LTI_TOOL_URL` en `LTI_PRIVATE_KEY`. Zie `.env.example`.
5. **Registreer de tool in Moodle** als beheerder: Sitebeheer > Plugins > Externe tool > Tools beheren > een tool handmatig configureren. Vervang `https://lab.school.be` door het adres van jouw Open E-lab.

   | Veld | Waarde |
   |---|---|
   | Tool URL | `https://lab.school.be/api/lti/launch` |
   | LTI-versie | LTI 1.3 |
   | Publieke sleutel | Keyset URL `https://lab.school.be/api/lti/jwks` |
   | Initiate login URL | `https://lab.school.be/api/lti/login` |
   | Redirection URI(s) | `https://lab.school.be/api/lti/launch` |
   | Deep Linking | aan, Content Selection URL `https://lab.school.be/api/lti/launch` |
   | Gebruik van de tool | tonen in de activiteitenkiezer en als vooraf ingestelde tool |
   | Standaard startcontainer | insluiten, zonder blokken |
   | Privacy | naam en e-mailadres delen: **Altijd** |
   | Services, cijfers | alleen voor het synchroniseren van cijfers |
   | Aanvaard cijfers van de tool | zoals opgegeven in Deep Linking, of delegeer naar de leraar |
   | Icoon | `https://lab.school.be/icon.svg` |

6. **Vul de waarden van Moodle in:** Moodle geeft een client-id en een deployment-id. Zet ze in `LTI_CLIENT_ID` en `LTI_DEPLOYMENT_ID` en rol opnieuw uit.
7. **Test in een proefcursus:** een leraar voegt een activiteit toe, een cursist opent ze.

Zolang een van de waarden ontbreekt, antwoorden de adressen onder `/api/lti/` met status 503.

De keyset URL werkt pas als `LTI_CLIENT_ID` ingevuld is. Vraagt Moodle de sleutel al bij de registratie, zet er dan even een voorlopige waarde in.

### Hoe het loopt

1. Moodle opent `/api/lti/login`. Open E-lab maakt een ondertekende state met een eenmalige code en stuurt de browser naar Moodle.
2. Moodle post een ondertekend token naar `/api/lti/launch`. Open E-lab controleert de handtekening, de uitgever, de client-id, de eenmalige code en het e-mailadres.
3. Open E-lab zoekt de Firebase-gebruiker met dat adres, of maakt hem aan. `/lti/start` meldt de browser aan en opent de oefening of map.
4. Bij Deep Linking opent `/lti/kiezen`. Het antwoord gaat ondertekend terug naar Moodle, dat de activiteit maakt.

Een activiteit verwijst altijd naar `/oefen/<id>` of `/mappen/<id>`; een ander doel volgt Open E-lab niet.

## Op punten en het cijferboek

Een leraar zet een oefening die zichzelf verbetert op punten in het maak- of bewerkformulier. Hij kiest het totaal en welke poging telt: de eerste of de beste. Elk item weegt even zwaar. In **Beheer** zet je deze functie aan of uit met de schakelaar *Op punten*.

- **Welke werkvormen:** quiz, lezen, invulzinnen, zinnen bouwen, volgorde, sorteren, werkwoorden, rekenen, paren koppelen, escaperoom en de woordtrainer.
- **Wat telt:** alleen een volledige ronde. Foute items opnieuw doen telt niet als nieuwe poging. Bij de quiz met tweede kans telt alleen wat bij de eerste kans juist was.
- **Zonder Moodle** ziet de cursist zijn score op het eindscherm en gaat ze nergens naartoe.
- **Met LTI** maakt Moodle bij een oefening op punten meteen een cijferkolom. Na een volledige ronde gaat de score daarheen, behalve als er al een cijfer staat dat volgens de keuze van de leraar blijft.
- **Privacy:** Open E-lab bewaart geen punten op naam. Wat er al staat, vraagt het telkens aan Moodle.

**De browser rekent de score uit.** Een handige cursist kan voor zichzelf een andere score insturen. Gebruik dit voor oefenen en permanente evaluatie, niet voor een examen.

## Lokaal testen

Je hebt Docker en Java nodig. Alles draait op je eigen pc.

1. Start Moodle 5.1 op `http://localhost:9081` en registreer Open E-lab:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/lti/moodle-proef.ps1
   ```

   Het script schrijft de sleutel, de client-id en de aanmeldgegevens van een proefleraar en proefcursist naar `.lti-lokaal/`. Die map staat niet in git.

2. Start de emulators: `npx firebase emulators:start --project demo-open-elab --only auth,firestore`.
3. Start Open E-lab op poort 3020 met deze omgevingsvariabelen:

   | Variabele | Waarde |
   |---|---|
   | `NEXT_PUBLIC_FIREBASE_API_KEY` | `emulator` |
   | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `localhost` |
   | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` en `GCLOUD_PROJECT` | `demo-open-elab` |
   | `NEXT_PUBLIC_FIREBASE_APP_ID` | `1:0:web:emulator` |
   | `NEXT_PUBLIC_FIRESTORE_EMULATOR` en `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8089` |
   | `NEXT_PUBLIC_AUTH_EMULATOR` en `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9099` |
   | `MOODLE_URL` | `http://localhost:9081` |
   | `LTI_TOOL_URL` | `http://localhost:3020` |
   | `LTI_CLIENT_ID`, `LTI_DEPLOYMENT_ID`, `LTI_PRIVATE_KEY` | uit `.lti-lokaal/` |

4. Zet proefmateriaal klaar: `node scripts/lti/proefmateriaal.mjs`.

Zonder Docker spelen `scripts/lti/nep-platform.mjs` en `scripts/lti/nep-deeplink.mjs` Moodle na. Wacht een halve minuut tussen twee keer draaien: de server haalt een nieuwe sleutel van het platform niet vaker op.

Een Moodle op `localhost` kan je niet koppelen aan een Open E-lab op het internet: de server moet de sleutels en het cijferboek van Moodle kunnen bereiken.

## Waar het staat

| Onderdeel | Bestand |
|---|---|
| Het token van Moodle lezen (zonder netwerk) | `src/lib/lti/claims.ts` |
| Instellingen, eigen sleutel, sleutels van Moodle | `src/lib/server/lti.ts` |
| Aanmelden op e-mailadres, eenmalige code | `src/lib/server/aanmelden.ts` |
| Scores en het cijferboek | `src/lib/server/cijfers.ts` |
| Routes | `src/app/api/lti/` |
| Aanmeldpagina en keuzevenster | `src/app/lti/` |
| Puntenkeuze en omrekenen | `src/lib/punten.ts` |
| Tests | `tests/unit/lti.test.ts`, `tests/unit/punten.test.ts` |
