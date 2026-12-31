ALTER TABLE players ADD COLUMN elo INTEGER NOT NULL DEFAULT 1000;
--> statement-breakpoint
ALTER TABLE players ADD COLUMN rated INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE players ADD COLUMN victories INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE players ADD COLUMN alias TEXT;
--> statement-breakpoint
CREATE INDEX ladder_order ON players(elo DESC, victories DESC) WHERE rated>0;
--> statement-breakpoint
ALTER TABLE results ADD COLUMN pool TEXT;
--> statement-breakpoint
ALTER TABLE results ADD COLUMN delta INTEGER;
--> statement-breakpoint
ALTER TABLE results ADD COLUMN walkover INTEGER;
--> statement-breakpoint
CREATE TABLE matchmaking (
  ticket TEXT PRIMARY KEY NOT NULL,
  account TEXT UNIQUE,
  pool TEXT NOT NULL,
  card TEXT NOT NULL,
  elo INTEGER NOT NULL,
  joined INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  code TEXT,
  seat TEXT
);
--> statement-breakpoint
CREATE INDEX waiting_by_pool ON matchmaking(pool,code,seen);
--> statement-breakpoint
CREATE INDEX tickets_by_room ON matchmaking(code);
