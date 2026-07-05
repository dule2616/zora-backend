import { Router } from 'express';
import { pool } from '../lib/db.mjs';
import { toLatin } from '../lib/translit.mjs';

export const adminRouter = Router();
const API_KEY = process.env.API_KEY || '';

function requireKey(req, res, next) {
  if (!API_KEY) return res.status(500).json({ error: 'API_KEY nije podešen' });
  if (req.get('x-api-key') !== API_KEY) return res.status(401).json({ error: 'Neispravan API ključ' });
  next();
}
function pick(b) {
  const { id, name, cat, lat, lon, rating, address, season, desc, photo, ...rest } = b;
  return { id, name, cat, lat, lon, rating, address, season, desc, photo, extra: rest };
}

adminRouter.post('/places', requireKey, async (req, res) => {
  const f = pick(req.body || {});
  if (f.id == null || !f.name || !f.cat || f.lat == null || f.lon == null)
    return res.status(400).json({ error: 'Obavezno: id, name, cat, lat, lon' });
  try {
    await pool.query(
      `INSERT INTO places (id,name,name_latn,cat,lat,lon,rating,address,season,description,photo,extra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [f.id, f.name, toLatin(f.name), f.cat, f.lat, f.lon, f.rating ?? 0, f.address ?? null, f.season ?? null, f.desc ?? null, f.photo ?? null, JSON.stringify(f.extra || {})]);
    res.status(201).json({ ok: true, id: f.id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'id već postoji' });
    if (e.code === '23503') return res.status(400).json({ error: 'nepoznata kategorija (cat)' });
    res.status(500).json({ error: 'Greška pri kreiranju' });
  }
});

adminRouter.put('/places/:id', requireKey, async (req, res) => {
  const f = pick(req.body || {});
  const { rowCount } = await pool.query(
    `UPDATE places SET name=COALESCE($2,name), name_latn=COALESCE($3,name_latn), cat=COALESCE($4,cat),
       lat=COALESCE($5,lat), lon=COALESCE($6,lon), rating=COALESCE($7,rating), address=COALESCE($8,address),
       season=COALESCE($9,season), description=COALESCE($10,description), photo=COALESCE($11,photo),
       extra=COALESCE($12,extra), version=version+1 WHERE id=$1`,
    [req.params.id, f.name ?? null, f.name ? toLatin(f.name) : null, f.cat ?? null, f.lat ?? null, f.lon ?? null,
     f.rating ?? null, f.address ?? null, f.season ?? null, f.desc ?? null, f.photo ?? null,
     f.extra && Object.keys(f.extra).length ? JSON.stringify(f.extra) : null]);
  if (!rowCount) return res.status(404).json({ error: 'Nije pronađeno' });
  res.json({ ok: true });
});

adminRouter.delete('/places/:id', requireKey, async (req, res) => {
  const hard = req.query.hard === '1';
  const q = hard
    ? await pool.query('DELETE FROM places WHERE id=$1', [req.params.id])
    : await pool.query("UPDATE places SET status='archived', version=version+1 WHERE id=$1", [req.params.id]);
  if (!q.rowCount) return res.status(404).json({ error: 'Nije pronađeno' });
  res.json({ ok: true, mode: hard ? 'deleted' : 'archived' });
});
