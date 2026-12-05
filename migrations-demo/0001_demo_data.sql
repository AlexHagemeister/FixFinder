-- The demo's shared data (issue #74): problems and the reports filed on them, rabbles, campaigns, who joined which,
-- problem updates, campaign comments, and photos. Words follow GLOSSARY.md. The request and response types the
-- Worker serves from these tables are in src/data/types.ts.
--
-- Conventions:
-- - Times are ISO 8601 UTC timestamps in TEXT, like migrations/0001_model_calls.sql.
-- - Ids are TEXT. Seeded rows may use readable ids ("milvia-graffiti"); new rows get a UUID.
-- - A user id points at Better Auth's "user" table, created in 0002_better_auth.sql. SQLite accepts a reference to a
--   table created later; D1 checks foreign keys when rows are written. Seeded fake users are rows in "user" too.
-- - Length caps on text are checked by the Worker (LIMITS in src/data/types.ts), not here, so changing one needs no
--   migration.

-- A photo's bytes, served by the Worker at /api/data/photos/<id>. Kept in its own table so reading a problem never
-- loads image bytes.
-- D1 limit: a string, BLOB, or whole row is at most 2,000,000 bytes (developers.cloudflare.com/d1/platform/limits).
-- The Worker refuses anything over MAX_PHOTO_BYTES (src/data/types.ts), set below that with room to spare. Uploads
-- are the app's already-shrunk JPEG (src/lookup/shrink-photo.ts: 1024 px long side); seed photos are the WebP images in
-- src/ui/parts/. A SQL statement is at most 100,000 bytes, so a seed photo goes in as a bound parameter, never as a
-- hex literal in the SQL text (pothole.webp alone is about 81 KB, 162 KB as hex).
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  -- Like "image/jpeg" or "image/webp". The photo route sends it back as Content-Type.
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  -- Who uploaded it. Null for seed photos.
  uploaded_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

-- A problem: something broken at one location. It comes into being with the first report filed on it, so every
-- problem has at least one row in reports, and its earliest report is the original one.
CREATE TABLE problems (
  id TEXT PRIMARY KEY,
  -- What the problem is, like "Pothole in the bike lane". The first report's description.
  description TEXT NOT NULL,
  -- The location as a person would say it, like "Shattuck & Rose".
  location TEXT NOT NULL,
  -- The location detail (GLOSSARY.md) as JSON, shaped like LocationDetail in src/location/location-detail.ts. File
  -- your own report starts from it. Null when the report had none.
  location_detail TEXT,
  -- Copied from the location detail so the Worker can work out distances without parsing JSON. Null with it.
  latitude REAL,
  longitude REAL,
  -- The first report's photo, shown as the problem's photo.
  photo_id TEXT NOT NULL REFERENCES photos(id),
  -- Who filed the first report. They become a member when someone starts a rabble on the problem.
  reported_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

-- A report someone filed and confirmed sending: the first one on a problem, or one filed on its rabble with File your
-- own report. Shown with the poster's name. Saving one needs sign-in.
CREATE TABLE reports (
  -- Made by the app before the report is sent, so saving it again after the sign-in round trip changes nothing.
  id TEXT PRIMARY KEY,
  problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  -- Who it went to, by public name, like "Berkeley Public Works".
  responsible_party TEXT NOT NULL,
  -- Where FixFinder found the responsible party (GLOSSARY.md, Source).
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  -- The responsible party's case number, when the user has one. Null otherwise.
  case_number TEXT,
  -- The report text the user sent.
  report_text TEXT NOT NULL,
  photo_id TEXT NOT NULL REFERENCES photos(id),
  -- 1 when the user chose the rabble's photo instead of taking a new one, 0 otherwise.
  uses_rabble_photo INTEGER NOT NULL DEFAULT 0 CHECK (uses_rabble_photo IN (0, 1)),
  -- When the user confirmed sending it.
  filed_at TEXT NOT NULL
);

CREATE INDEX reports_problem ON reports (problem_id, filed_at);
CREATE INDEX reports_user ON reports (user_id, filed_at);

-- A rabble: everyone behind one problem. It shares its problem's id, and a problem has a rabble once someone starts
-- one. The page and feed show it as a rabble from then on.
CREATE TABLE rabbles (
  problem_id TEXT PRIMARY KEY REFERENCES problems(id) ON DELETE CASCADE,
  started_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL
);

-- Who is in each rabble. Starting a rabble adds the starter and the problem's original reporter. One row per person,
-- so joining twice changes nothing; the joined count is the number of rows.
CREATE TABLE rabble_members (
  rabble_id TEXT NOT NULL REFERENCES rabbles(problem_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (rabble_id, user_id)
);

CREATE INDEX rabble_members_user ON rabble_members (user_id);

-- A campaign: people behind something a location is missing, like public restrooms in a park. It involves no report.
CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  -- What people want there, like "Public restrooms open".
  goal TEXT NOT NULL,
  location TEXT NOT NULL,
  -- Where the phone was, when the starter used their location. Null when they typed the location.
  latitude REAL,
  longitude REAL,
  -- The optional photo. Null shows the pin.
  photo_id TEXT REFERENCES photos(id),
  started_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL
);

-- Who is in each campaign. The starter is its first member. One row per person, as with rabble_members.
CREATE TABLE campaign_members (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (campaign_id, user_id)
);

CREATE INDEX campaign_members_user ON campaign_members (user_id);

-- A problem update: what someone saw about a problem, and when. It carries no author, signed in or not, so anyone can
-- add one without signing in (the Worker rate-limits and length-caps them). Report status reads the newest one.
CREATE TABLE problem_updates (
  id TEXT PRIMARY KEY,
  problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  -- still-there, gone, note (describes what changed), or fixed (marks the problem reported fixed).
  kind TEXT NOT NULL CHECK (kind IN ('still-there', 'gone', 'note', 'fixed')),
  -- What they saw, in their words. Null when the kind says it all.
  text TEXT,
  -- A photo taken after the fix. Only seeded updates have one for now.
  photo_id TEXT REFERENCES photos(id),
  -- The SHA-256 of the undo token, as lowercase hex. The token itself goes back once, to whoever added the update,
  -- and undoing deletes the row. Null for seeded updates, which nobody can undo.
  undo_token_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX problem_updates_problem ON problem_updates (problem_id, created_at);

-- A campaign comment: a member's entry in a campaign's Comments section. Shown with the poster's name. Posting one
-- needs sign-in and membership.
CREATE TABLE campaign_comments (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX campaign_comments_campaign ON campaign_comments (campaign_id, created_at);
