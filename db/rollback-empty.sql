-- Only for empty, never-used installs. Keep saved games on ordinary code rollback.
BEGIN;
LOCK rooms, receipts, narrations IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM rooms) OR EXISTS (SELECT 1 FROM receipts) THEN
    RAISE EXCEPTION 'Data exists. Refusing destructive rollback.';
  END IF;
END $$;
DROP TABLE narrations, receipts, rooms;
COMMIT;
