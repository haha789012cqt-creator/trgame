BEGIN;
CREATE TABLE IF NOT EXISTS rooms (
  code text PRIMARY KEY,
  roster text[] NOT NULL,
  story text NOT NULL,
  pack_version text NOT NULL,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rooms_roster ON rooms USING gin(roster);
CREATE TABLE IF NOT EXISTS receipts (
  actor text NOT NULL,
  request_id text NOT NULL,
  digest text NOT NULL,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor,request_id)
);
CREATE TABLE IF NOT EXISTS narrations (
  code text REFERENCES rooms ON DELETE CASCADE,
  turn integer NOT NULL,
  anchor text NOT NULL,
  start_after timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  PRIMARY KEY (code,turn)
);
COMMIT;
