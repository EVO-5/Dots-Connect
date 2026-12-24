DROP TRIGGER buffer_capacity;
--> statement-breakpoint
DROP TRIGGER buffer_answer;
--> statement-breakpoint
DELETE FROM buffer WHERE source='answer';
--> statement-breakpoint
ALTER TABLE events ADD COLUMN work_state text NOT NULL DEFAULT 'waiting';
--> statement-breakpoint
ALTER TABLE events ADD COLUMN revision integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE events ADD COLUMN hold_until integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE events ADD COLUMN reaction text;
--> statement-breakpoint
ALTER TABLE actions ADD COLUMN outcome text;
--> statement-breakpoint
CREATE INDEX event_queue ON events(scope,status,work_state,received);
--> statement-breakpoint
CREATE INDEX buffer_key ON buffer(scope,source,key);
--> statement-breakpoint
CREATE TRIGGER queue_close AFTER UPDATE OF work_state ON events
WHEN NEW.work_state IN ('completed','dismissed')
BEGIN
  DELETE FROM buffer WHERE scope=NEW.scope AND key=NEW.id AND source='event';
END;
--> statement-breakpoint
CREATE TRIGGER queue_send AFTER INSERT ON actions
WHEN NEW.kind='send' AND NEW.event IS NOT NULL
BEGIN
  UPDATE events SET work_state='sending' WHERE scope=NEW.scope AND id=NEW.event;
END;
--> statement-breakpoint
CREATE TRIGGER queue_receipt AFTER UPDATE OF result ON actions
WHEN NEW.kind='send' AND NEW.event IS NOT NULL AND OLD.result IS NULL
BEGIN
  UPDATE events SET work_state=CASE WHEN NEW.sent IS NOT NULL THEN 'completed'
    WHEN NEW.outcome='rejected' THEN 'failed' ELSE 'unknown' END
  WHERE scope=NEW.scope AND id=NEW.event AND status='accepted' AND work_state='sending';
END;
