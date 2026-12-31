CREATE TABLE move_tickets (
 digest TEXT PRIMARY KEY NOT NULL,
 expires INTEGER NOT NULL,
 payload TEXT NOT NULL,
 owner INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX move_expiry ON move_tickets(expires);
--> statement-breakpoint
CREATE TABLE moved_profiles (
 account TEXT PRIMARY KEY NOT NULL,
 session_digest TEXT UNIQUE NOT NULL
);
