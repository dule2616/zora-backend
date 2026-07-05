import { Router } from 'express';
import { pool } from '../lib/db.mjs';
import { requireAuth } from '../lib/auth.mjs';

export const syncRouter = Router();

// GET /sync?since=<ISO>  -> sve korisničke promene od kursora (uklj. brisanja=tombstone)
// Klijent primenjuje: deleted=true -> ukloni lokalno; inače upsert. Sve idempotentno.
syncRouter.get('/sync', requireAuth, async (req, res) => {
  const since = req.query.since ? new Date(String(req.query.since)) : new Date(0);
  if (isNaN(since.getTime())) return res.status(400).json({ error: 'neispravan "since"' });
  const uid = req.user.sub;
  try {
    const fav = await pool.query(
      `SELECT place_id, deleted_at, updated_at FROM favorites
       WHERE user_id=$1 AND updated_at > $2 ORDER BY updated_at`, [uid, since]);
    const rev = await pool.query(
      `SELECT place_id, rating, body, deleted_at, updated_at FROM reviews
       WHERE user_id=$1 AND updated_at > $2 ORDER BY updated_at`, [uid, since]);

    res.json({
      serverTime: new Date().toISOString(),   // sledeći "since"
      favorites: fav.rows.map(r => ({ placeId: Number(r.place_id), deleted: !!r.deleted_at, updatedAt: r.updated_at })),
      reviews:   rev.rows.map(r => ({ placeId: Number(r.place_id), rating: r.rating, body: r.body, deleted: !!r.deleted_at, updatedAt: r.updated_at }))
    });
  } catch (e) { res.status(500).json({ error: 'Greška pri sinhronizaciji' }); }
});
