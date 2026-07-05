import { Router } from 'express';
import { pool } from '../lib/db.mjs';

export const placesRouter = Router();

function toApp(r) {
  return {
    id: Number(r.id), name: r.name, cat: r.cat, lat: r.lat, lon: r.lon,
    rating: r.rating != null ? Number(r.rating) : 0,
    ratingCount: r.rating_count != null ? Number(r.rating_count) : 0,
    address: r.address ?? undefined, season: r.season ?? undefined,
    desc: r.description ?? undefined, photo: r.photo ?? undefined,
    ...(r.extra && typeof r.extra === 'object' ? r.extra : {})
  };
}
async function currentVersion() {
  const { rows } = await pool.query('SELECT places_version, updated_at FROM content_meta WHERE id=1');
  return rows[0] || { places_version: 1, updated_at: new Date() };
}

placesRouter.get('/places', async (req, res) => {
  try {
    const where = []; const params = [];
    const add = (sql, val) => { params.push(val); where.push(sql.replace('$$', '$' + params.length)); };
    if (req.query.status !== 'all') where.push("status = 'active'");
    if (req.query.cat) add('cat = $$', String(req.query.cat));
    if (req.query.q) add("search_vector @@ websearch_to_tsquery('simple', unaccent($$))", String(req.query.q));
    let orderBy = 'id ASC';
    if (req.query.near) {
      const [la, lo] = String(req.query.near).split(',').map(Number);
      const radius = Number(req.query.radius || 20000);
      if (Number.isFinite(la) && Number.isFinite(lo)) {
        params.push(lo, la, radius);
        const pt = `ST_SetSRID(ST_MakePoint($${params.length-2},$${params.length-1}),4326)::geography`;
        where.push(`ST_DWithin(geom, ${pt}, $${params.length})`);
        orderBy = `geom <-> ${pt}`;
      }
    }
    if (req.query.bbox) {
      const b = String(req.query.bbox).split(',').map(Number);
      if (b.length === 4 && b.every(Number.isFinite)) {
        params.push(...b); const n = params.length;
        where.push(`ST_Intersects(geom, ST_MakeEnvelope($${n-3},$${n-2},$${n-1},$${n},4326)::geography)`);
      }
    }
    const limit = Math.min(Number(req.query.limit || 1000), 5000);
    const sql = `SELECT id,name,cat,lat,lon,rating,rating_count,address,season,description,photo,extra
                 FROM places ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY ${orderBy} LIMIT ${limit}`;
    const { rows } = await pool.query(sql, params);
    const meta = await currentVersion();
    res.json({ schema: 'zora.places/v1', version: meta.places_version, updatedAt: meta.updated_at, count: rows.length, places: rows.map(toApp) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Greška pri čitanju lokacija' }); }
});

placesRouter.get('/places/:id', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id,name,cat,lat,lon,rating,rating_count,address,season,description,photo,extra FROM places WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Nije pronađeno' });
  res.json(toApp(rows[0]));
});

// javne recenzije za mesto
placesRouter.get('/places/:id/reviews', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.rating, r.body, r.updated_at, COALESCE(u.display_name,'Anoniman') AS author
     FROM reviews r JOIN users u ON u.id=r.user_id
     WHERE r.place_id=$1 AND r.deleted_at IS NULL ORDER BY r.updated_at DESC LIMIT 200`, [req.params.id]);
  res.json({ reviews: rows.map(r => ({ rating: r.rating, body: r.body, author: r.author, updatedAt: r.updated_at })) });
});
