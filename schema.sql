-- KScore - Esquema SQLite para Cloudflare D1
-- Ejecutar con:
-- npx wrangler d1 execute kscore_db --file=./schema.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  school_club TEXT NOT NULL,
  role TEXT DEFAULT 'parent',
  consent_given INTEGER NOT NULL DEFAULT 0,
  consent_date DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_school_club ON users(school_club);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  school_name TEXT NOT NULL,
  sponsor_name TEXT,
  sponsor_logo_url TEXT
);

CREATE INDEX IF NOT EXISTS idx_teams_school_name ON teams(school_name);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  match_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  sport TEXT NOT NULL,
  category TEXT,
  school_club TEXT NOT NULL,
  team_local_name TEXT NOT NULL,
  team_visitor_name TEXT NOT NULL,
  score_local INTEGER NOT NULL,
  score_visitor INTEGER NOT NULL,
  duration_seconds INTEGER,
  match_data TEXT NOT NULL,
  created_by TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_matches_school_club ON matches(school_club);
CREATE INDEX IF NOT EXISTS idx_matches_sport ON matches(sport);
CREATE INDEX IF NOT EXISTS idx_matches_match_date ON matches(match_date);
