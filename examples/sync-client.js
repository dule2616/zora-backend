// ===========================================================================
// ZORA · primer klijenta za nalog + sync (plain JS, radi u Capacitor WebView-u)
// Cilj: pokazati kako ZORA-app.html da poveže omiljeno/recenzije sa serverom,
// uz zadržavanje offline-first ponašanja (lokalno stanje + delta sync).
//
// Ovo NIJE ugrađeno u aplikaciju — to je Korak 3b (povezivanje klijenta).
// Koristi kao referencu / copy-paste osnovu.
// ===========================================================================

const API = "http://localhost:4000"; // u produkciji: https://tvoj-domen

const Store = {
  get token() { try { return localStorage.getItem("zora_token"); } catch { return null; } },
  set token(t) { try { t ? localStorage.setItem("zora_token", t) : localStorage.removeItem("zora_token"); } catch {} },
  get since() { try { return localStorage.getItem("zora_since") || ""; } catch { return ""; } },
  set since(s) { try { localStorage.setItem("zora_since", s); } catch {} },
};

function authHeaders() {
  const h = { "Content-Type": "application/json" };
  if (Store.token) h["Authorization"] = "Bearer " + Store.token;
  return h;
}

// ---- Nalog ----
async function register(email, password, displayName) {
  const r = await fetch(API + "/auth/register", { method: "POST", headers: authHeaders(),
    body: JSON.stringify({ email, password, displayName }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error);
  Store.token = j.token; return j.user;
}
async function login(email, password) {
  const r = await fetch(API + "/auth/login", { method: "POST", headers: authHeaders(),
    body: JSON.stringify({ email, password }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error);
  Store.token = j.token; return j.user;
}
function logout() { Store.token = null; Store.since = ""; }

// ---- Akcije (idempotentne; bezbedne za offline replay) ----
const addFavorite    = (placeId) => fetch(`${API}/me/favorites/${placeId}`, { method: "PUT", headers: authHeaders() });
const removeFavorite = (placeId) => fetch(`${API}/me/favorites/${placeId}`, { method: "DELETE", headers: authHeaders() });
const upsertReview   = (placeId, rating, body) =>
  fetch(`${API}/me/reviews/${placeId}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ rating, body }) });

// ---- Delta sync: povuci sve promene od poslednjeg puta ----
async function pullSync() {
  if (!Store.token) return null;
  const url = API + "/sync" + (Store.since ? "?since=" + encodeURIComponent(Store.since) : "");
  const r = await fetch(url, { headers: authHeaders() });
  if (r.status === 401) { logout(); return null; }   // istekao token
  const data = await r.json();

  // primeni na lokalno stanje (ovde samo primer — poveži sa svojim `favorites`/`reviews`)
  for (const f of data.favorites) {
    if (f.deleted) localRemoveFavorite(f.placeId);
    else           localAddFavorite(f.placeId);
  }
  for (const rv of data.reviews) {
    if (rv.deleted) localRemoveReview(rv.placeId);
    else            localSetReview(rv.placeId, rv.rating, rv.body);
  }
  Store.since = data.serverTime;  // sledeći sync kreće odavde
  return data;
}

// Stub-ovi koje vežeš sa postojećim stanjem u ZORA-app.html:
function localAddFavorite(id)    { /* npr. favorites.push(name) … */ }
function localRemoveFavorite(id) { /* … */ }
function localSetReview(id, rating, body) { /* … */ }
function localRemoveReview(id)   { /* … */ }

// Tipičan tok pri pokretanju: ako ima token → pullSync() u pozadini.
// Pri svakoj akciji: prvo lokalno (optimistic), pa pozovi server (offline → red za retry).
