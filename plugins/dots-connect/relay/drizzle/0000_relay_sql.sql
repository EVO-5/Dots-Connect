CREATE TABLE `actions` (
	`k` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`event` text,
	`at` integer NOT NULL,
	`kind` text NOT NULL,
	`signature` text,
	`chat` text,
	`topic` text,
	`msg` text,
	`parent` text,
	`preview` text,
	`result` text,
	`log` text,
	`seen` integer,
	`sent` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sent_message` ON `actions` (`scope`,`chat`,`topic`,`msg`) WHERE msg IS NOT NULL;--> statement-breakpoint
CREATE INDEX `action_log` ON `actions` (`scope`,`at`);--> statement-breakpoint
CREATE INDEX `action_event` ON `actions` (`scope`,`event`,`at`) WHERE event IS NOT NULL;--> statement-breakpoint
CREATE INDEX `action_expiry` ON `actions` (`at`) WHERE kind != 'send';--> statement-breakpoint
CREATE INDEX `log_expiry` ON `actions` (`at`) WHERE log IS NOT NULL;--> statement-breakpoint
CREATE TABLE `buffer` (
	`slot` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scope` text NOT NULL,
	`source` text NOT NULL,
	`key` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `buffer_expiry` ON `buffer` (`expires`);--> statement-breakpoint
CREATE TABLE `events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scope` text NOT NULL,
	`id` text NOT NULL,
	`chat` text NOT NULL,
	`topic` text NOT NULL,
	`received` integer NOT NULL,
	`expires` integer NOT NULL,
	`status` text NOT NULL,
	`lease` text,
	`retry` integer,
	`attempt` integer DEFAULT 0 NOT NULL,
	`duplicates` integer DEFAULT 0 NOT NULL,
	`msg` text,
	`parent` text,
	`route` text,
	`payload` text,
	`preview` text,
	`detail` text,
	`peer` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_identity` ON `events` (`scope`,`id`);--> statement-breakpoint
CREATE INDEX `event_context` ON `events` (`scope`,`chat`,`topic`,`msg`,`seq`);--> statement-breakpoint
CREATE INDEX `event_recent` ON `events` (`scope`,`seq`);--> statement-breakpoint
CREATE INDEX `event_expiry` ON `events` (`expires`);--> statement-breakpoint
CREATE INDEX `event_peers` ON `events` (`scope`,`chat`,`received`) WHERE peer=1;--> statement-breakpoint
CREATE TABLE `peer_limits` (
	`scope` text NOT NULL,
	`kind` text NOT NULL,
	`event` text NOT NULL,
	`peer` text NOT NULL,
	`at` integer NOT NULL,
	`turns` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `peer_event` ON `peer_limits` (`scope`,`kind`,`event`);--> statement-breakpoint
CREATE INDEX `peer_recent` ON `peer_limits` (`scope`,`kind`,`peer`,`at`);--> statement-breakpoint
CREATE INDEX `peer_total` ON `peer_limits` (`scope`,`kind`,`at`);--> statement-breakpoint
CREATE INDEX `peer_expiry` ON `peer_limits` (`at`);--> statement-breakpoint
CREATE TABLE `directory` (
	`k` text PRIMARY KEY NOT NULL,
	`revision` text NOT NULL,
	`envelope` text NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER buffer_event AFTER UPDATE OF status ON events
WHEN NEW.status='accepted' AND OLD.status='pending'
BEGIN
  INSERT INTO buffer(scope,source,key,expires) VALUES (NEW.scope,'event',NEW.id,NEW.expires);
END;
--> statement-breakpoint
CREATE TRIGGER buffer_answer AFTER UPDATE OF preview ON actions
WHEN NEW.preview IS NOT NULL AND OLD.preview IS NULL
BEGIN
  INSERT INTO buffer(scope,source,key,expires) VALUES (NEW.scope,'answer',NEW.k,NEW.at+3600000);
END;
--> statement-breakpoint
CREATE TRIGGER buffer_capacity AFTER INSERT ON buffer
BEGIN
  DELETE FROM buffer WHERE slot<=NEW.slot-100;
END;
--> statement-breakpoint
CREATE TRIGGER buffer_cleanup AFTER INSERT ON events
BEGIN
  DELETE FROM buffer WHERE expires<=NEW.received;
END;
--> statement-breakpoint
CREATE TRIGGER erase_body AFTER DELETE ON buffer
BEGIN
  UPDATE events SET payload=NULL,preview=NULL,route=NULL,status=CASE WHEN status='revoked' THEN status ELSE 'expired' END
    WHERE OLD.source='event' AND scope=OLD.scope AND id=OLD.key;
  UPDATE actions SET preview=NULL WHERE OLD.source='answer' AND k=OLD.key;
END;
--> statement-breakpoint
CREATE TRIGGER erase_revoked AFTER UPDATE OF status ON events
WHEN NEW.status='revoked' AND OLD.status!='revoked'
BEGIN
  DELETE FROM buffer WHERE source='event' AND scope=NEW.scope AND key=NEW.id;
  DELETE FROM buffer WHERE source='answer' AND scope=NEW.scope AND key IN
    (SELECT k FROM actions WHERE scope=NEW.scope AND chat=NEW.chat AND preview IS NOT NULL);
END;
