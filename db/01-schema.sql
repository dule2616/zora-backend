-- ===========================================================================
-- ZORA · Korak 2 · PostgreSQL + PostGIS šema
-- Pokreće se automatski pri prvom dizanju baze (docker-entrypoint-initdb.d).
-- ===========================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS unaccent;     -- folding dijakritike za pretragu
CREATE EXTENSION IF NOT EXISTS pgcrypto;     -- gen_random_uuid (za buduće tabele)

-- --------------------------------------------------------------------------
-- KATEGORIJE  (priroda / istorija / grad / manastir)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  key       text PRIMARY KEY,            -- stabilan ključ koji app već koristi
  label_sr  text NOT NULL,
  color     text NOT NULL
);

INSERT INTO categories (key, label_sr, color) VALUES
  ('priroda',  'Priroda',  '#2c6e49'),
  ('istorija', 'Istorija', '#b5532e'),
  ('grad',     'Grad',     '#C1121F'),
  ('manastir', 'Manastir', '#7a4fb5')
ON CONFLICT (key) DO NOTHING;

-- --------------------------------------------------------------------------
-- REGIONI  (minimalno za sad; popunjava se kasnije)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS regions (
  id    bigserial PRIMARY KEY,
  name  text UNIQUE NOT NULL
);

-- --------------------------------------------------------------------------
-- PLACES  (POI) — id ostaje stabilan numerički identitet iz seed-a
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS places (
  id            bigint PRIMARY KEY,
  name          text NOT NULL,
  name_latn     text,                    -- latinica (za transliteraciju u pretrazi)
  cat           text NOT NULL REFERENCES categories(key),
  region_id     bigint REFERENCES regions(id),
  lat           double precision NOT NULL,
  lon           double precision NOT NULL,
  -- geo kolona se automatski računa iz lon/lat → uvek u sinhronu
  geom          geography(Point,4326)
                  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography) STORED,
  rating        numeric(2,1) NOT NULL DEFAULT 0,   -- placeholder dok ne dođu recenzije
  rating_count  integer NOT NULL DEFAULT 0,
  address       text,
  season        text,
  description    text,
  photo         text,
  -- proširivost bez migracija: phone, website, hours, tags, images...
  extra         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        text NOT NULL DEFAULT 'active',     -- active / draft / archived
  search_vector tsvector,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  version       integer NOT NULL DEFAULT 1
);

-- --------------------------------------------------------------------------
-- INDEKSI  (gde se „lomi" performansa)
-- --------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_places_geom    ON places USING gist (geom);                 -- blizu mene / viewport
CREATE INDEX IF NOT EXISTS idx_places_search  ON places USING gin  (search_vector);        -- full-text
CREATE INDEX IF NOT EXISTS idx_places_cat_rt  ON places (cat, rating DESC);                 -- najbolje po kategoriji
CREATE INDEX IF NOT EXISTS idx_places_active  ON places (status) WHERE status = 'active';   -- samo aktivne
CREATE INDEX IF NOT EXISTS idx_places_updated ON places (updated_at);                       -- sync kursor

-- --------------------------------------------------------------------------
-- TRIGGER: osveži search_vector + updated_at na svaku izmenu reda
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION places_row_touch() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
      setweight(to_tsvector('simple', unaccent(coalesce(NEW.name, ''))),        'A')
   || setweight(to_tsvector('simple', unaccent(coalesce(NEW.name_latn, ''))),   'A')
   || setweight(to_tsvector('simple', unaccent(coalesce(NEW.address, ''))),     'B')
   || setweight(to_tsvector('simple', unaccent(coalesce(NEW.description, ''))), 'C');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_places_touch ON places;
CREATE TRIGGER trg_places_touch
  BEFORE INSERT OR UPDATE ON places
  FOR EACH ROW EXECUTE FUNCTION places_row_touch();

-- --------------------------------------------------------------------------
-- CONTENT META: globalna verzija sadržaja (veza sa Korakom 1 / app sync)
-- Svaka izmena u places automatski poveća places_version → app povuče novo.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS content_meta (
  id             integer PRIMARY KEY DEFAULT 1,
  places_version integer NOT NULL DEFAULT 1,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_meta_single_row CHECK (id = 1)
);
INSERT INTO content_meta (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION bump_places_version() RETURNS trigger AS $$
BEGIN
  UPDATE content_meta
     SET places_version = places_version + 1,
         updated_at = now()
   WHERE id = 1;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_places_version ON places;
CREATE TRIGGER trg_places_version
  AFTER INSERT OR UPDATE OR DELETE ON places
  FOR EACH STATEMENT EXECUTE FUNCTION bump_places_version();
