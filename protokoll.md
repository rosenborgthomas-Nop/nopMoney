# nopMoney — protokoll

Projektets minne för det nya kapitlet. nopEKONOMI i `MSMoneyproject` är vardagsprogrammet och lämnas orört.

## 2026-12-19: Nytt kapitel — moderfilen i Drive

### Beslut
- Telefonen ska både läsa och skriva.
- Moderfilen förblir en synlig `Boknamn.json` i Google Drive.
- Åtkomstvägen byts: Drive som molnfil via Google-inloggning, inte webbläsarens mapphandtag.
- Först kontrakt, sedan Drive-prov på dator och telefon, sedan tunn app.
- En skrivväg för båda enheterna. Lokal exportkopia kan komma senare som säkerhetskopia.

### Gjort i den här omgången
- Lagringskontrakt i `KONTRAKT.md`.
- Provsida `spike.html` för läs/skriv av samma testfil.
- Tunn app: öppna/skapa bok, konton, kontoutdrag, transaktion, spara.

### Kvar innan vardagsbyte
- Google Cloud-projekt, Drive API och OAuth-klient för webb. Authorized origin lokalt: `http://localhost:8765`.
- Datorn har loggat in, skapat `nopMoney-prov.json` och höjt räknaren till 1.
- Telefonen kan inte använda `localhost` eller `192.168.1.5`. Google godkänner inte hemmaadresser som OAuth-origin.
- Drive-provet publiceras på GitHub Pages: `https://rosenborgthomas-nop.github.io/nopMoney/spike.html`
- Drive-provet godkänt 2026-12-19: dator och telefon läser och skriver samma testfil; gammal revision stoppas.
- Nästa prov: tunn app mot `nopMoney-kopia.json`. Originalboken `nopEKONOMI.json` ska inte skrivas.
- Den tunna appen är byggd, men vardagsbyte sker först när liveprovet är godkänt och en kopia av den riktiga boken kan öppnas.
- Kopietestet med tunn app godkänt 2026-12-19: dator och telefon läste samma `nopMoney-kopia.json`; telefonen sparade en post som datorn såg.
- Full variant `nopEKONOMI.html` i nopMoney: samma vyer som MSMoney, men kommunikationen är Drive-inloggning som i den tunna appen. MSMoneyproject är orört. Liveboken `nopEKONOMI.json` ska inte skrivas.
- Full Drive-variant godkänd 2026-12-19: dator och telefon öppnade `nopMoney-kopia`; telefonen sparade en post som datorn såg.
- Rapport **Årsperioder** rättad 2026-12-25: hela kalenderår 1/1–31/12 från första till sista året (inte bokens första/sista transaktionsdatum).
