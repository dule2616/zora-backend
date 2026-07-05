import 'dotenv/config';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const SECRET  = process.env.JWT_SECRET  || 'dev-secret-PROMENI-ME';
const EXPIRES = process.env.JWT_EXPIRES || '30d';

export const hashPassword   = (pw)        => bcrypt.hash(pw, 10);
export const verifyPassword = (pw, hash)  => bcrypt.compare(pw, hash);
export const signToken      = (user)      => jwt.sign({ sub: user.id, email: user.email }, SECRET, { expiresIn: EXPIRES });

export function requireAuth(req, res, next) {
  const h = req.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Potreban token' });
  try { req.user = jwt.verify(token, SECRET); next(); }
  catch { return res.status(401).json({ error: 'Neispravan ili istekao token' }); }
}
