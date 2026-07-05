# ZORA · Deploy na server (produkcija)

Cilj: podići backend na javni server sa **HTTPS-om**, da nalozi/omiljeno/recenzije rade
i van `localhost`. Ceo stack (baza + API + Caddy za automatski HTTPS) diže se u kontejnerima.

## Šta ti treba
1. **VPS** (mali server). Jeftino i sasvim dovoljno za start:
   - Hetzner Cloud (CX22, ~€4/mes) · DigitalOcean · Vultr · Contabo.
   - Uzmi Ubuntu 24.04, 1–2 GB RAM.
2. **Domen** (npr. `tvojdomen.rs`) i mogućnost da dodaš **A-zapis**.

## Korak 1 — DNS
Kod registrara domena dodaj **A-zapis**:
```
Tip: A   Ime: api   Vrednost: <IP tvog servera>
```
→ dobijaš `api.tvojdomen.rs`. (Sačekaj par minuta da se propagira.)

## Korak 2 — Server: instaliraj Docker
Uloguj se na server (`ssh root@<IP>`) i:
```bash
curl -fsSL https://get.docker.com | sh
```
(Docker Compose v2 dolazi uz Docker.)

## Korak 3 — Prebaci projekat na server
Sa svog računara (iz foldera backend-a):
```bash
scp -r . root@<IP>:/opt/zora
```
ili `git clone` ako ti je u repou. Zatim na serveru: `cd /opt/zora`.

## Korak 4 — Podesi .env
```bash
cp .env.production.example .env
nano .env
```
- Upiši svoj **DOMAIN** (`api.tvojdomen.rs`).
- Tajne (`POSTGRES_PASSWORD`, `API_KEY`, `JWT_SECRET`) su već popunjene jakim vrednostima —
  možeš ih ostaviti ili zameniti svojim.
- `CORS_ORIGIN` ostavi `*` za početak.

## Korak 5 — Digni stack
```bash
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```
Caddy će **sam** povući HTTPS sertifikat za tvoj domen (potrebno je da su portovi 80 i 443
otvoreni i da A-zapis pokazuje na server). Prvo dizanje traje minut-dva.

## Korak 6 — Ubaci lokacije (jednom)
```bash
docker compose -f docker-compose.prod.yml --env-file .env run --rm api npm run seed
```

## Korak 7 — Provera
```bash
curl https://api.tvojdomen.rs/health          # {"ok":true}
curl https://api.tvojdomen.rs/places | head    # tvoje lokacije
```
Ili pokreni pun test sa svog računara:
```bash
API_URL=https://api.tvojdomen.rs npm test
```

## Korak 8 — Poveži aplikaciju
U `ZORA-app.html`:
```js
var PLACES_URL = "https://api.tvojdomen.rs/places";
```
Time se automatski uključuju i **nalog + recenzije** u aplikaciji (dugme „Prijava" gore desno).
Admin panel (`admin.html`): API URL = `https://api.tvojdomen.rs`, API ključ = tvoj `API_KEY`.

---

## Održavanje
- Izmena koda → `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`
- Nove migracije baze → `... run --rm api npm run migrate`
- Logovi → `docker compose -f docker-compose.prod.yml logs -f api`
- Bekap baze → `docker compose -f docker-compose.prod.yml exec db pg_dump -U zora zora > backup.sql`

## Bezbednost (obavezno pre pravih korisnika)
- Jake tajne u `.env` (već su generisane). **Nikad** ne stavljaj `.env` u git.
- Firewall: pusti samo 22, 80, 443 (`ufw allow 22,80,443/tcp`). Port baze (5432) **ne** otvaraj javno — ostaje interni.
- Kad budeš imao web klijent na domenu, suzi `CORS_ORIGIN` sa `*` na taj domen.
- Za veći obim kasnije: zaseban managed Postgres, bekap raspored, i (po arhitekturi) refresh-token rotacija.
