-- Additive. Existing rooms are never rewritten. Apply with the migration identity.
BEGIN;
CREATE TABLE IF NOT EXISTS heroes (
 id uuid PRIMARY KEY,
 owner text NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 card jsonb NOT NULL,
 growth jsonb NOT NULL DEFAULT '{}',
 items jsonb NOT NULL DEFAULT '[]',
 tales jsonb NOT NULL DEFAULT '[]',
 busy_code text REFERENCES rooms(code) ON DELETE SET NULL,
 lost boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS heroes_owner ON heroes(owner, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS heroes_one_per_member ON heroes(owner,busy_code) WHERE busy_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS hero_receipts (
 owner text NOT NULL,
 request_id text NOT NULL,
 digest text NOT NULL,
 hero_id uuid NOT NULL REFERENCES heroes(id),
 PRIMARY KEY(owner,request_id)
);
CREATE INDEX IF NOT EXISTS rooms_recent ON rooms(updated_at DESC,code DESC);
COMMIT;
