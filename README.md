# ZORA · Backend (Korak 2 + 3)

Mali, ali pravi backend: **PostgreSQL + PostGIS** + `/places` API + **admin za kuratora**,
a od Koraka 3 i **nalozi**, **omiljeno/recenzije na serveru** sa **sinhronizacijom između uređaja**.
Od sada `rating` više nije ručni — **automatski je prosek iz recenzija**.

## Struktura (modularno, po domenima)
```
server.mjs            povezivanje svih ruta
lib/  db, auth (JWT+bcrypt), translit (cir->lat)
routes/
  auth.mjs    /auth/register · /auth/login · /auth/me
  places.mjs  GET /places · /places/:id · /places/:id/reviews
  admin.mjs   POST/PUT/DELETE /places  (x-api-key, kurator)
  me.mjs      /me/favorites · /me/reviews  (token)
  sync.mjs    /sync  (token, delta izmedju uredjaja)
db/
  01-schema.sql   places, categories, indeksi, content_meta
  02-step3.sql    users, favorites, reviews, auto-rating
  migrate.mjs     primeni sve db/*.sql redom
  seed.mjs        ubaci places.json
admin.html              panel za kuratora
examples/sync-client.js kako klijent radi nalog + sync
```

## Pokretanje (~3 minuta)
```bash
docker compose up -d        # Postgres+PostGIS; obe seme se primene automatski
cp .env.example .env        # promeni API_KEY i JWT_SECRET
npm install
npm run seed                # ubaci 30 lokacija
npm start                   # http://localhost:4000
```
> Vec imas bazu iz Koraka 2? Pokreni `npm run migrate` da dodas Korak 3 tabele (idempotentno).

## Sta je novo u Koraku 3

### Nalozi
| Metoda | Putanja | Telo |
|---|---|---|
| POST | `/auth/register` | `{ email, password, displayName }` -> `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` -> `{ token, user }` |
| GET | `/auth/me` | (Bearer token) -> profil |

### Omiljeno i recenzije (Bearer token)
| Metoda | Putanja | Opis |
|---|---|---|
| GET | `/me/favorites` | lista `placeIds` |
| PUT | `/me/favorites/:placeId` | dodaj (idempotentno) |
| DELETE | `/me/favorites/:placeId` | ukloni (tombstone) |
| GET | `/me/reviews` | moje recenzije |
| PUT | `/me/reviews/:placeId` | `{ rating:1-5, body }` — jedna po mestu |
| DELETE | `/me/reviews/:placeId` | obrisi moju recenziju |
| GET | `/places/:id/reviews` | javne recenzije mesta |

### Sinhronizacija izmedju uredjaja
```
GET /sync?since=<ISO>   (Bearer token)
-> { serverTime, favorites:[{placeId,deleted,updatedAt}], reviews:[{placeId,rating,body,deleted,updatedAt}] }
```
Klijent zapamti `serverTime` i sledeci put posalje kao `since`. `deleted:true` znaci "ukloni lokalno".
Sve akcije idu na **prirodne kljuceve** (korisnik+mesto) pa su **idempotentne** -> bezbedan offline replay.

### Auto-rating (rating vise nije rucni)
Kad korisnik doda/izmeni/obrise recenziju, trigger u bazi automatski preracuna
`places.rating` (prosek) i `places.rating_count`. Time se i `content_meta` verzija poveca,
pa aplikacije povuku osvezene ocene. Rucno upisivanje ocene vise nije potrebno.

## Brzi test (curl)
```bash
curl -s -XPOST localhost:4000/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"test@zora.rs","password":"tajna123","displayName":"Test"}'
TOKEN=...   # uzmi iz odgovora
curl -s -XPUT localhost:4000/me/favorites/1 -H "Authorization: Bearer $TOKEN"
curl -s -XPUT localhost:4000/me/reviews/1 -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"rating":5,"body":"Sjajno!"}'
curl -s localhost:4000/places/1            # rating se sada automatski promenio
curl -s "localhost:4000/sync" -H "Authorization: Bearer $TOKEN"
```

## Povezivanje sa aplikacijom
- **Lokacije:** `PLACES_URL = "http://localhost:4000/places"` (kao u Koraku 1/2).
- **Nalog + sync:** vidi `examples/sync-client.js` — login + `pullSync()`; povezes stub-ove
  sa postojecim `favorites`/`reviews` stanjem u `ZORA-app.html` ("Korak 3b" — povezivanje klijenta).

## Napomene (iskreno)
- **Token** je za sad dugotrajan JWT (30 dana), bez refresh-rotacije. Za produkciju: kraci access +
  rotirajuci refresh (vec je u arhitekturi). Stavi jak `JWT_SECRET`, HTTPS, i ogranici `CORS_ORIGIN`.
- **Lozinke** su hesirane (bcrypt). "Zaboravljena lozinka" tok dolazi kasnije (email servis).
- **Pretraga** ostaje Postgres FTS do Koraka 4 (OpenSearch kad kolicina zahteva).
- **Sync** je server-authoritative, idempotentan po prirodnim kljucevima. Za slozenije slucajeve
  (kolekcije sa redosledom) uvodi se mutation-id outbox — kako raste, po arhitekturi.

## Test
Posle `npm start` (u drugom terminalu):
```bash
npm test            # automatski e2e: registracija → omiljeno → recenzija → auto-rating → sync
# ili shell varijanta (treba jq):
./test.sh
```
`npm test` ispisuje PASS/FAIL za svaki korak i vraća izlazni kod 0 ako sve prođe.
