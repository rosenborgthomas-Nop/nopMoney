# Lagringskontrakt — nopMoney

Kort regelbok för moderfilen. Gäller provsidan och den tunna appen.

## Moderfilen

- Boken är en synlig fil `Boknamn.json` i användarens Google Drive.
- Filen ska gå att öppna, kopiera och säkerhetskopiera utanför appen.
- Formatet är samma som i nopEKONOMI: antingen kuvertet `hemekonomi-book` version 1, eller ett äldre rått bokobjekt med `order` och `accounts`.
- Kuvertet innehåller `format`, `version`, `name`, `savedAt` och `book`.
- Appen (skalet) kommer från webben. Bokföringen ligger i Drive, inte hos GitHub.

## Kontakt

- Dator och telefon når samma fil via Google Drive som molnfil, med samma fil-id.
- Åtkomst sker efter Google-inloggning. Behörigheten är `drive.file`: bara filer som appen skapat eller öppnat.
- Sparade mapphandtag, File System Access och manuell filväljare är inte vägen till moderfilen.
- En lokal arbetskopia får finnas för snabb öppning och tillfälligt offline. Kopian är inte sanningen.
- Sanningen är filen i Drive efter en lyckad skrivning.

## Vem som får skriva

- Både dator och telefon får läsa och skriva.
- En redigerare i taget. Drive slår inte ihop två JSON-böcker.
- Före varje skrivning läses filens aktuella revision (`md5Checksum`, annars `version` / `modifiedTime`).
- Om revisionen ändrats sedan boken öppnades eller senast sparades, stoppas skrivningen. Användaren väljer: läs om från Drive, eller avbryt.
- Appen skriver aldrig över en nyare revision i tysthet.

## Offline

- Utan nät får den lokala kopian visas.
- En ändring utan Drive-kontakt är osparad. Den ligger i kön och räknas inte som sparad i moderfilen.
- När kontakten kommer tillbaka skrivs kön bara om revisionen fortfarande är densamma. Annars blir det krock.
- Varje nätanrop har tidsgräns. Sidan får inte hänga på Drive.

## Oläsbar fil

- En fil som inte går att tolka som en bok är aldrig en tom bok.
- Vid oläsbar fil sägs det ifrån. Filen lämnas orörd. Ingen tom bok skrivs tillbaka.

## Status som alltid ska synas

- Kontakt med Drive
- Lokal kopia
- Osparat
- Krock
- Ingen kontakt

## Det här kontraktet kräver inte

- Rapporter, trend, budget eller import. De kommer efter att telefonen kan spara en riktig post till moderfilen.
- Att den dagliga nopEKONOMI ändras. Den förblir orörd tills den nya appen klarar samma bok.
