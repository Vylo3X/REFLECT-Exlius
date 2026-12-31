CREATE TABLE players (
  account TEXT PRIMARY KEY NOT NULL,
  slot TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kit INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE results (
  account TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('online','practice')),
  id TEXT NOT NULL,
  played INTEGER NOT NULL,
  place TEXT NOT NULL,
  rival TEXT NOT NULL,
  scored INTEGER NOT NULL,
  conceded INTEGER NOT NULL,
  best INTEGER NOT NULL,
  perfects INTEGER NOT NULL,
  PRIMARY KEY (account,mode,id)
);
--> statement-breakpoint
CREATE INDEX results_by_date ON results(account,mode,played DESC);
