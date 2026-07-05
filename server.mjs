// ===========================================================================
// ZORA · API server (Korak 3) — modularno po domenima.
//   /auth/*    registracija, prijava, me
//   /places*   javne lokacije + recenzije (GET)
//   /places    izmene za kuratora (x-api-key)
//   /me/*      omiljeno + moje recenzije (token)
//   /sync      delta sinhronizacija između uređaja (token)
// ===========================================================================
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authRouter }   from './routes/auth.mjs';
import { placesRouter } from './routes/places.mjs';
import { adminRouter }  from './routes/admin.mjs';
import { meRouter }     from './routes/me.mjs';
import { syncRouter }   from './routes/sync.mjs';

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use(authRouter);
app.use(placesRouter);   // GET rute (čitanje)
app.use(adminRouter);    // POST/PUT/DELETE /places (x-api-key)
app.use(meRouter);       // /me/* (token)
app.use(syncRouter);     // /sync (token)

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`ZORA API (Korak 3) sluša na http://localhost:${PORT}`));
