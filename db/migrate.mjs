import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const files = (await readdir(__dirname)).filter(f => f.endsWith('.sql')).sort();
for (const f of files) {
  const sql = await readFile(join(__dirname, f), 'utf8');
  process.stdout.write(`→ primenjujem ${f} ... `);
  await pool.query(sql);
  console.log('OK');
}
console.log('✓ Migracije primenjene.');
await pool.end();
