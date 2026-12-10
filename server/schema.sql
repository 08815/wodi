CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS games (
  id BIGSERIAL PRIMARY KEY,
  room_code TEXT NOT NULL,
  player_count INTEGER NOT NULL,
  winner TEXT NOT NULL,
  civilian_word TEXT NOT NULL,
  undercover_word TEXT NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_players (
  game_id BIGINT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  seat_no INTEGER NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  guest_name TEXT,
  role TEXT NOT NULL,
  word TEXT NOT NULL,
  won BOOLEAN NOT NULL,
  eliminated_round INTEGER,
  PRIMARY KEY (game_id, seat_no)
);

CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS game_players_user_idx ON game_players(user_id);
CREATE INDEX IF NOT EXISTS games_ended_idx ON games(ended_at DESC);
