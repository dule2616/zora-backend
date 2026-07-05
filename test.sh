#!/usr/bin/env bash
# ZORA brzi test (curl). Pokreni posle `npm start`.  Treba `jq`.
set -e
API="${API_URL:-http://localhost:4000}"
echo "→ $API"
EMAIL="test_$(date +%s)@zora.rs"
TOKEN=$(curl -s -XPOST $API/auth/register -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"tajna123\",\"displayName\":\"Test\"}" | jq -r .token)
echo "token: ${TOKEN:0:20}..."
curl -s -XPUT  $API/me/favorites/1 -H "Authorization: Bearer $TOKEN" >/dev/null && echo "omiljeno #1 ✓"
curl -s -XPUT  $API/me/reviews/1   -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"rating":5,"body":"Sjajno!"}' >/dev/null && echo "recenzija #1 ✓"
echo "rating mesta #1 sada:"; curl -s $API/places/1 | jq '{rating, ratingCount}'
echo "sync:";                 curl -s $API/sync -H "Authorization: Bearer $TOKEN" | jq '{favorites, reviews}'
