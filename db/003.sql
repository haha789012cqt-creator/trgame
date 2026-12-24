-- Additive, no rewriting of room snapshots or existing character biographies.
BEGIN;
ALTER TABLE heroes ADD COLUMN IF NOT EXISTS fate text CHECK (fate IN ('new','pending','escaped','stranded','dead'));
ALTER TABLE heroes ADD COLUMN IF NOT EXISTS life jsonb NOT NULL DEFAULT '[]';
ALTER TABLE heroes ADD COLUMN IF NOT EXISTS review text;
CREATE INDEX IF NOT EXISTS heroes_by_name ON heroes(owner,lower(card->>'name'));
COMMIT;
