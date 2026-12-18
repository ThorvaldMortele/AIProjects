-- One row per player, game, day and event ("play", "finish", ...).
-- Duplicates are ignored, so reloading a page doesn't inflate counts or use up writes.
CREATE TABLE plays (
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  player TEXT NOT NULL,
  event TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX plays_unique ON plays (game, day, player, event);
CREATE INDEX plays_by_player ON plays (game, player, day);

-- Every score sent. The board keeps each player's best per day,
-- so replayable games can submit many times.
CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  player TEXT NOT NULL,
  score REAL NOT NULL,
  name TEXT,
  data TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX submissions_by_day ON submissions (game, day, player, score);
