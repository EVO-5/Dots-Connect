-- One dedicated Relay database. Count only encrypted mailbox envelopes.
-- Backfill existing reservations without touching bodies or deadlines.
CREATE TABLE inbox_usage (
  id integer PRIMARY KEY NOT NULL,
  items integer NOT NULL,
  bytes integer NOT NULL
);
--> statement-breakpoint
INSERT INTO inbox_usage(id,items,bytes)
SELECT 1,count(*),coalesce(sum(coalesce(length(CAST(payload AS BLOB)),0) + coalesce(length(CAST(route AS BLOB)),0) + coalesce(length(CAST(preview AS BLOB)),0)),0)
FROM events WHERE payload IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER mailbox_insert AFTER INSERT ON events
WHEN NEW.payload IS NOT NULL
BEGIN
  UPDATE inbox_usage SET items=items+1, bytes=bytes+coalesce(length(CAST(NEW.payload AS BLOB)),0) + coalesce(length(CAST(NEW.route AS BLOB)),0) + coalesce(length(CAST(NEW.preview AS BLOB)),0)
  WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER mailbox_change AFTER UPDATE OF payload,route,preview ON events
WHEN NEW.payload IS NOT NULL OR OLD.payload IS NOT NULL
BEGIN
  UPDATE inbox_usage SET items=items+(NEW.payload IS NOT NULL)-(OLD.payload IS NOT NULL),
    bytes=bytes
      +CASE WHEN NEW.payload IS NULL THEN 0 ELSE coalesce(length(CAST(NEW.payload AS BLOB)),0) + coalesce(length(CAST(NEW.route AS BLOB)),0) + coalesce(length(CAST(NEW.preview AS BLOB)),0) END
      -CASE WHEN OLD.payload IS NULL THEN 0 ELSE coalesce(length(CAST(OLD.payload AS BLOB)),0) + coalesce(length(CAST(OLD.route AS BLOB)),0) + coalesce(length(CAST(OLD.preview AS BLOB)),0) END
  WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER mailbox_delete AFTER DELETE ON events
WHEN OLD.payload IS NOT NULL
BEGIN
  UPDATE inbox_usage SET items=items-1, bytes=bytes-(coalesce(length(CAST(OLD.payload AS BLOB)),0) + coalesce(length(CAST(OLD.route AS BLOB)),0) + coalesce(length(CAST(OLD.preview AS BLOB)),0))
  WHERE id=1;
END;
