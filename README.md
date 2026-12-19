# nopMoney

Nytt kapitel. Moderfilen är en synlig JSON-bok i Google Drive. Dator och telefon når samma fil via Google-inloggning.

Den dagliga appen ligger kvar i `MSMoneyproject` och ska inte ändras härifrån.

## Starta lokalt

```powershell
python -m http.server 8765
```

Öppna sedan:

- Drive-prov: [http://localhost:8765/spike.html](http://localhost:8765/spike.html)
- Tunn app: [http://localhost:8765/index.html](http://localhost:8765/index.html)
- Full app med Drive-kontakt: [http://localhost:8765/nopEKONOMI.html](http://localhost:8765/nopEKONOMI.html)

Google-inloggning kräver `http://localhost:8765`, inte `file://`.

Telefonen använder GitHub Pages:

- Drive-prov: [https://rosenborgthomas-nop.github.io/nopMoney/spike.html](https://rosenborgthomas-nop.github.io/nopMoney/spike.html)

## Google Cloud, en gång

1. Skapa ett projekt på [Google Cloud Console](https://console.cloud.google.com/).
2. Aktivera **Google Drive API**.
3. OAuth-samtycke: External, läge Testing, lägg till ditt eget Google-konto som testanvändare.
4. Skapa en OAuth-klient av typen **Web application**.
5. Authorized JavaScript origins:
   - `http://localhost:8765`
   - `http://127.0.0.1:8765`
   - `https://rosenborgthomas-nop.github.io`
6. Klistra in **Client ID** i provsidan eller appen. Det är en lång kod som slutar på `.apps.googleusercontent.com`. Det är inte din e-postadress. E-posten används först när Google ber dig logga in. Client ID sparas bara i den här webbläsaren.

För eget bruk kan du välja **Personal mode** i Google Auth Platform. Då fungerar appen bara för det Google-konto som skapade projektet.

Behörigheten är `drive.file`. Appen ser bara filer den själv skapat eller öppnat.

## Liveprov

Använd en testmapp i Drive, inte den bok du lever på.

1. Datorn loggar in och skapar `nopMoney-prov.json`.
2. Telefonen loggar in med samma konto och läser samma fil, utan filväljare.
3. Telefonen höjer testräknaren och sparar.
4. Datorn läser om och ser det nya värdet.
5. Datorn sparar tillbaka.
6. Telefonen ser datorns ändring.
7. Ett sparförsök mot en gammal revision stoppas.

Om något steg misslyckas stannar kapitlet där.

## Filer

| Fil | Roll |
|-----|------|
| `KONTRAKT.md` | Lagringsregler |
| `spike.html` | Drive-prov |
| `index.html` | Tunn app |
| `nopEKONOMI.html` | Full app från MSMoney, med Drive-kontakt i stället för bokmapp |
| `js/drive-store.js` | Drive-kontakt, revision, tidsgräns |
| `js/book-format.js` | Bokformat och oläsbar fil |
