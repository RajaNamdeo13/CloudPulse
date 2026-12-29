CREATE TABLE IF NOT EXISTS users(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, password_hash text NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash text PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS services(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, name text NOT NULL, url text NOT NULL,
  interval_s int NOT NULL DEFAULT 15, status text NOT NULL DEFAULT 'UNKNOWN', bad int NOT NULL DEFAULT 0, good int NOT NULL DEFAULT 0, checked_at timestamptz);
CREATE TABLE IF NOT EXISTS checks(service_id int NOT NULL REFERENCES services ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(), ok boolean NOT NULL, latency_ms int NOT NULL, error text);
CREATE INDEX IF NOT EXISTS checks_recent ON checks(service_id, at DESC);
CREATE TABLE IF NOT EXISTS incidents(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, service_id int NOT NULL REFERENCES services ON DELETE CASCADE, cause text NOT NULL, evidence text[] NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_open ON incidents(service_id) WHERE resolved_at IS NULL;
CREATE TABLE IF NOT EXISTS steps(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, incident_id int NOT NULL REFERENCES incidents ON DELETE CASCADE, title text NOT NULL, hint text NOT NULL, auto text, done_at timestamptz);
ALTER TABLE users ADD COLUMN IF NOT EXISTS webhook text;
ALTER TABLE services ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS alert_email text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_chat text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status_slug text UNIQUE;
