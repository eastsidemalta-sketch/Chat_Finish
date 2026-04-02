-- Esegui su Supabase (SQL editor). Tabelle per default variant per segmento + etichette leggibili.

-- Default variant vincente per (country_id, source_id) — usato dopo fase esplorazione o da ricalcolo admin.
CREATE TABLE IF NOT EXISTS experiment_segment_defaults (
  country_id text NOT NULL,
  source_id text NOT NULL,
  default_variant_type text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (country_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_experiment_segment_defaults_country
  ON experiment_segment_defaults (country_id);

-- Etichette opzionali per dashboard (es. ES → Spagna, FB → Meta Ads).
CREATE TABLE IF NOT EXISTS experiment_country_labels (
  country_id text PRIMARY KEY,
  label text NOT NULL
);

CREATE TABLE IF NOT EXISTS experiment_source_labels (
  source_id text PRIMARY KEY,
  label text NOT NULL
);

-- Colonne opzionali su experiments_tracking per analisi senza join sempre su users.
ALTER TABLE experiments_tracking
  ADD COLUMN IF NOT EXISTS source_id text,
  ADD COLUMN IF NOT EXISTS country_id text;

CREATE INDEX IF NOT EXISTS idx_experiments_tracking_source_country
  ON experiments_tracking (source_id, country_id);

COMMENT ON TABLE experiment_segment_defaults IS
  'Variant di default per funnel per combinazione country_id × source_id (dopo A/B o ricalcolo admin).';
COMMENT ON TABLE experiment_country_labels IS
  'Mappa country_id (codice prodotto) → nome visualizzato in dashboard.';
COMMENT ON TABLE experiment_source_labels IS
  'Mappa source_id (codice prodotto) → nome visualizzato in dashboard.';

-- Esempi (opzionale): sostituisci con i tuoi codici prodotto.
-- INSERT INTO experiment_country_labels (country_id, label) VALUES
--   ('ES', 'Spagna'),
--   ('IT', 'Italia')
-- ON CONFLICT (country_id) DO UPDATE SET label = EXCLUDED.label;
--
-- INSERT INTO experiment_source_labels (source_id, label) VALUES
--   ('FB', 'Meta / Facebook'),
--   ('TT', 'TikTok')
-- ON CONFLICT (source_id) DO UPDATE SET label = EXCLUDED.label;
