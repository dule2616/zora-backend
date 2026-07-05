// ===========================================================================
// ZORA · seed: učitava places.json u bazu (idempotentno - UPSERT po id).
// Pokretanje:  npm run seed
// ===========================================================================
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { toLatin } from '../lib/translit.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const JSON_PATH = join(__dirname, '..', 'places.json');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });


async function main() {
  const raw = JSON.parse(await readFile(JSON_PATH, 'utf8'));
  const places = Array.isArray(raw) ? raw : raw.places;
  if (!Array.isArray(places)) throw new Error('places.json nema niz "places"');

  const client = await pool.connect();
  let ok = 0;
  try {
    await client.query('BEGIN');
    for (const p of places) {
      // poznata polja izdvajamo; sve ostalo ide u "extra" (proširivost)
      const { id, name, cat, lat, lon, rating, address, season, desc, photo, ...rest } = p;
      await client.query(
        `INSERT INTO places (id, name, name_latn, cat, lat, lon, rating, address, season, description, photo, extra)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO UPDATE SET
           name=EXCLUDED.name, name_latn=EXCLUDED.name_latn, cat=EXCLUDED.cat,
           lat=EXCLUDED.lat, lon=EXCLUDED.lon, rating=EXCLUDED.rating,
           address=EXCLUDED.address, season=EXCLUDED.season,
           description=EXCLUDED.description, photo=EXCLUDED.photo, extra=EXCLUDED.extra`,
        [ id, name, toLatin(name), cat, lat, lon, rating ?? 0,
          address ?? null, season ?? null, desc ?? null, photo ?? null,
          JSON.stringify(rest || {}) ]
      );
      ok++;
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  console.log(`✓ Seed gotov: ${ok} lokacija u bazi.`);
  await pool.end();
}

main().catch(err => { console.error('✗ Seed greška:', err.message); process.exit(1); });
