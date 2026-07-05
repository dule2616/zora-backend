// ===========================================================================
// ZORA · e2e smoke test (Korak 3)
// Pokretanje (posle `npm start` u drugom terminalu):  npm test
// Bez dodatnih zavisnosti — koristi ugrađeni fetch (Node 18+).
// Podesi drugu adresu:  API_URL=https://tvoj-domen npm test
// ===========================================================================
const API = process.env.API_URL || 'http://localhost:4000';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✓', msg); } else { fail++; console.log('  ✗ FAIL:', msg); } };
const j  = async (r) => { try { return await r.json(); } catch { return {}; } };

async function main() {
  console.log('ZORA e2e test →', API, '\n');

  // 0) health
  try {
    const r = await fetch(API + '/health');
    ok(r.ok, 'health: server odgovara');
  } catch (e) {
    console.log('\n✗ Ne mogu da se povežem na ' + API + ' — da li je `npm start` pokrenut?');
    process.exit(1);
  }

  // 1) registracija (nasumičan email da je test ponovljiv)
  const email = `test_${Date.now()}@zora.rs`;
  let reg = await fetch(API + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'tajna123', displayName: 'Test Korisnik' })
  });
  let regBody = await j(reg);
  ok(reg.status === 201 && regBody.token, 'registracija vraća token');
  const token = regBody.token;
  const auth = { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };

  // 2) pogrešna lozinka → 401
  let badLogin = await fetch(API + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'pogresna' })
  });
  ok(badLogin.status === 401, 'pogrešna lozinka → 401');

  // 3) /me bez tokena → 401
  let noAuth = await fetch(API + '/me/favorites');
  ok(noAuth.status === 401, 'pristup /me bez tokena → 401');

  // 4) stanje mesta #1 pre recenzije
  let before = await j(await fetch(API + '/places/1'));
  ok(before && before.id === 1, 'GET /places/1 vraća mesto');
  const countBefore = Number(before.ratingCount || 0);

  // 5) dodaj omiljeno #1
  ok((await fetch(API + '/me/favorites/1', { method: 'PUT', headers: auth })).ok, 'PUT omiljeno #1');
  let favs = await j(await fetch(API + '/me/favorites', { headers: auth }));
  ok(Array.isArray(favs.placeIds) && favs.placeIds.includes(1), 'omiljeno sadrži #1');

  // 6) ostavi recenziju 5★ na #1
  ok((await fetch(API + '/me/reviews/1', {
    method: 'PUT', headers: auth, body: JSON.stringify({ rating: 5, body: 'Predivno mesto!' })
  })).ok, 'PUT recenzija #1 (5★)');

  // 7) AUTO-RATING: rating_count mora porasti, rating u [1..5]
  let after = await j(await fetch(API + '/places/1'));
  ok(Number(after.ratingCount) >= countBefore + 1, `rating_count porastao (${countBefore} → ${after.ratingCount})`);
  ok(after.rating >= 1 && after.rating <= 5, `rating je validan prosek (${after.rating})`);

  // 8) javne recenzije mesta
  let pub = await j(await fetch(API + '/places/1/reviews'));
  ok(Array.isArray(pub.reviews) && pub.reviews.some(r => r.body === 'Predivno mesto!'), 'javne recenzije sadrže našu');

  // 9) SYNC: omiljeno i recenzija stižu kroz delta
  let sync1 = await j(await fetch(API + '/sync', { headers: auth }));
  ok(sync1.favorites.some(f => f.placeId === 1 && !f.deleted), 'sync: omiljeno #1 (aktivno)');
  ok(sync1.reviews.some(r => r.placeId === 1 && r.rating === 5), 'sync: recenzija #1 (5★)');
  const cursor = sync1.serverTime;

  // 10) ukloni omiljeno + obriši recenziju → tombstone kroz sync
  await fetch(API + '/me/favorites/1', { method: 'DELETE', headers: auth });
  await fetch(API + '/me/reviews/1', { method: 'DELETE', headers: auth });
  await new Promise(r => setTimeout(r, 50));
  let sync2 = await j(await fetch(API + '/sync?since=' + encodeURIComponent(cursor), { headers: auth }));
  ok(sync2.favorites.some(f => f.placeId === 1 && f.deleted), 'sync (delta): omiljeno #1 obeleženo deleted');
  ok(sync2.reviews.some(r => r.placeId === 1 && r.deleted), 'sync (delta): recenzija #1 obeležena deleted');

  // 11) rating_count se vratio nakon brisanja recenzije
  let restored = await j(await fetch(API + '/places/1'));
  ok(Number(restored.ratingCount) === countBefore, `rating_count vraćen na ${countBefore} (${restored.ratingCount})`);

  console.log(`\n${'─'.repeat(40)}\nREZULTAT: ${pass} prošlo, ${fail} palo`);
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('Greška u testu:', e.message); process.exit(1); });
