import { Router } from 'express';
import { pool } from '../lib/db.mjs';
import { requireAuth } from '../lib/auth.mjs';

export const meRouter = Router();
meRouter.use(requireAuth);

// ----- OMILJENO -----
meRouter.get('/me/favorites', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT place_id FROM favorites WHERE user_id=$1 AND deleted_at IS NULL ORDER BY updated_at DESC',
    [req.user.sub]);
  res.json({ placeIds: rows.map(r => Number(r.place_id)) });
});

meRouter.put('/me/favorites/:placeId', async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO favorites (user_id, place_id) VALUES ($1,$2)
       ON CONFLICT (user_id, place_id)
       DO UPDATE SET deleted_at=NULL, updated_at=now()`,
      [req.user.sub, req.params.placeId]);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Lokacija ne postoji' });
    res.status(500).json({ error: 'Greška' });
  }
});

meRouter.delete('/me/favorites/:placeId', async (req, res) => {
  await pool.query(
    'UPDATE favorites SET deleted_at=now(), updated_at=now() WHERE user_id=$1 AND place_id=$2',
    [req.user.sub, req.params.placeId]);
  res.json({ ok: true });
});

// ----- MOJE RECENZIJE (jedna po mestu, idempotentan upsert) -----
meRouter.get('/me/reviews', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT place_id, rating, body, updated_at FROM reviews
     WHERE user_id=$1 AND deleted_at IS NULL ORDER BY updated_at DESC`, [req.user.sub]);
  res.json({ reviews: rows.map(r => ({ placeId: Number(r.place_id), rating: r.rating, body: r.body, updatedAt: r.updated_at })) });
});

meRouter.put('/me/reviews/:placeId', async (req, res) => {
  const { rating, body } = req.body || {};
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'rating mora biti 1–5' });
  try {
    await pool.query(
      `INSERT INTO reviews (user_id, place_id, rating, body) VALUES ($1,$2,$3,$4)
       ON CONFLICT (user_id, place_id)
       DO UPDATE SET rating=EXCLUDED.rating, body=EXCLUDED.body, deleted_at=NULL, updated_at=now()`,
      [req.user.sub, req.params.placeId, rating, body || null]);
    res.json({ ok: true });   // trigger automatski preračuna places.rating
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Lokacija ne postoji' });
    res.status(500).json({ error: 'Greška' });
  }
});

meRouter.delete('/me/reviews/:placeId', async (req, res) => {
  await pool.query(
    'UPDATE reviews SET deleted_at=now(), updated_at=now() WHERE user_id=$1 AND place_id=$2',
    [req.user.sub, req.params.placeId]);
  res.json({ ok: true });
});
