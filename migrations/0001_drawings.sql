CREATE TABLE drawings (
  id INTEGER PRIMARY KEY,
  pixels TEXT NOT NULL CHECK (length(pixels) = 256),
  name TEXT NOT NULL,
  author TEXT NOT NULL,
  density REAL NOT NULL,
  submitted_at TEXT NOT NULL,
  -- pending: only its artist sees it. approved: in the gallery. declined: hidden, deleted after 30 days.
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  -- Random id from the artist's cookie, so they can see their own drawing. Cleared on approval.
  owner TEXT,
  decided_at TEXT
);
CREATE INDEX drawings_by_status ON drawings (status, submitted_at);

-- Daily posting limit. `visitor` is a one-way hash made with that day's random salt,
-- and both tables are emptied every day, so no address is ever stored.
CREATE TABLE day_salt (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
CREATE TABLE posts_today (
  day TEXT NOT NULL,
  visitor TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, visitor)
);
