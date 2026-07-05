import { Router } from 'express';
import { pool } from '../lib/db.mjs';
import { hashPassword, verifyPassword, signToken, requireAuth } from '../lib/auth.mjs';

export const authRouter = Router();

authRouter.post('/auth/register', async (req, res) => {
  const { email, password, displayName } = req.body || {};
  if (!email || !password || password.length < 6)
    return res.status(400).json({ error: 'Email i lozinka (min 6 znakova) su obavezni' });
  try {
    const hash = await hashPassword(password);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES (lower($1), $2, $3) RETURNING id, email, display_name`,
      [email, hash, displayName || null]
    );
    const user = rows[0];
    res.status(201).json({ token: signToken(user), user });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email već postoji' });
    res.status(500).json({ error: 'Greška pri registraciji' });
  }
});

authRouter.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  try {
    const { rows } = await pool.query(
      'SELECT id, email, display_name, password_hash FROM users WHERE email = lower($1)', [email || '']);
    const u = rows[0];
    if (!u || !(await verifyPassword(password || '', u.password_hash)))
      return res.status(401).json({ error: 'Pogrešan email ili lozinka' });
    const user = { id: u.id, email: u.email, display_name: u.display_name };
    res.json({ token: signToken(user), user });
  } catch (e) { res.status(500).json({ error: 'Greška pri prijavi' }); }
});

authRouter.get('/auth/me', requireAuth, async (req, res) => {
  const { rows } = await pool.query('SELECT id, email, display_name, created_at FROM users WHERE id=$1', [req.user.sub]);
  if (!rows.length) return res.status(404).json({ error: 'Nije pronađeno' });
  res.json(rows[0]);
});
