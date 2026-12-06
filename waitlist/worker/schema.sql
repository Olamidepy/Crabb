-- Crabb waitlist
CREATE TABLE IF NOT EXISTS entries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,  -- position in the nest
  handle      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  wallet      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  clan        TEXT NOT NULL,
  tasks       TEXT NOT NULL,                       -- JSON array of task ids the person clicked
  ref_code    TEXT NOT NULL UNIQUE,
  referred_by TEXT,                                -- ref_code of the inviter
  invites     INTEGER NOT NULL DEFAULT 0,
  verified    INTEGER NOT NULL DEFAULT 0,          -- set to 1 after you check tasks on X
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_entries_referred_by ON entries(referred_by);
