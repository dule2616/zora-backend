-- ===========================================================================
-- ZORA · Korak 3 · Nalozi + Omiljeno + Recenzije + auto-rating + sync tombstones
-- Primena: `npm run migrate`  (ili se primeni sama na svežoj bazi preko compose-a)
-- Bezbedno za ponovno pokretanje (IF NOT EXISTS / OR REPLACE).
-- ===========================================================================

-- --------------------------------------------------------------------------
-- KORISNICI
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  display_name  text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------------------------
-- OMILJENO  (soft-delete tombstone → brisanje se propagira na druge uređaje)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS favorites (
  user_id    uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id   bigint NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,                          -- NULL = aktivno
  PRIMARY KEY (user_id, place_id)
);
CREATE INDEX IF NOT EXISTS idx_fav_user_updated ON favorites (user_id, updated_at);

-- --------------------------------------------------------------------------
-- RECENZIJE  (jedna po korisniku po mestu → prirodno idempotentan upsert)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id   bigint NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (user_id, place_id)
);
CREATE INDEX IF NOT EXISTS idx_rev_user_updated ON reviews (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_rev_place ON reviews (place_id) WHERE deleted_at IS NULL;

-- --------------------------------------------------------------------------
-- AUTO-RATING: rating/rating_count na places se računa iz reviews.
-- Ovde `rating` prestaje da bude ručni placeholder (Korak 1/2) i postaje
-- denormalizovano polje izvedeno iz recenzija (kao u arhitekturi).
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION recompute_place_rating() RETURNS trigger AS $$
DECLARE pid bigint;
BEGIN
  pid := COALESCE(NEW.place_id, OLD.place_id);
  UPDATE places p SET
    rating = COALESCE(
      (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews r
        WHERE r.place_id = pid AND r.deleted_at IS NULL), 0),
    rating_count = COALESCE(
      (SELECT COUNT(*) FROM reviews r
        WHERE r.place_id = pid AND r.deleted_at IS NULL), 0)
  WHERE p.id = pid;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reviews_rating ON reviews;
CREATE TRIGGER trg_reviews_rating
  AFTER INSERT OR UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION recompute_place_rating();
