import { calendarSchema } from './calendar/schema';
export const schema = `
CREATE TABLE IF NOT EXISTS pg_workspace_google_codes(
  code_hash TEXT PRIMARY KEY, challenge TEXT NOT NULL, subject TEXT NOT NULL,
  email TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE,password TEXT,account BOOLEAN NOT NULL DEFAULT FALSE);
ALTER TABLE people ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS registered_at BIGINT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS last_sign_in BIGINT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspended_at BIGINT;
CREATE OR REPLACE FUNCTION meet_stamp_registration() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.account AND (TG_OP='INSERT' OR NOT OLD.account) THEN
    NEW.registered_at := (extract(epoch FROM statement_timestamp()) * 1000)::bigint;
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER meet_registration BEFORE INSERT OR UPDATE OF account ON people
  FOR EACH ROW EXECUTE FUNCTION meet_stamp_registration();
CREATE INDEX IF NOT EXISTS people_registration ON people(registered_at) WHERE account;
CREATE UNIQUE INDEX IF NOT EXISTS people_username ON people(lower(username)) WHERE username IS NOT NULL;
CREATE TABLE IF NOT EXISTS meet_admin(person TEXT PRIMARY KEY REFERENCES people(id));
CREATE TABLE IF NOT EXISTS account_access_events(
  id BIGSERIAL PRIMARY KEY,person TEXT NOT NULL REFERENCES people(id),
  actor TEXT NOT NULL REFERENCES people(id),suspended BOOLEAN NOT NULL,changed_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS access_events_by_person ON account_access_events(person,id DESC);
DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid='meet_admin'::regclass AND attname='singleton' AND NOT attisdropped
  ) THEN
    ALTER TABLE meet_admin DROP COLUMN singleton, DROP CONSTRAINT IF EXISTS meet_admin_person_key;
    ALTER TABLE meet_admin ADD PRIMARY KEY(person);
  END IF;
END $migration$;
ALTER TABLE meet_admin DROP COLUMN IF EXISTS playground_sso_owner;
CREATE TABLE IF NOT EXISTS meet_google_identities(subject TEXT PRIMARY KEY,person TEXT UNIQUE NOT NULL REFERENCES people(id));
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,person TEXT NOT NULL REFERENCES people(id),expires BIGINT NOT NULL);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS admin_password BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,title TEXT NOT NULL,host TEXT NOT NULL REFERENCES people(id),created BIGINT NOT NULL,ended BOOLEAN NOT NULL DEFAULT FALSE,locked BOOLEAN NOT NULL DEFAULT FALSE,lobby BOOLEAN NOT NULL DEFAULT TRUE,revision INTEGER NOT NULL DEFAULT 0,state JSONB NOT NULL);
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS scheduled_at BIGINT;
CREATE TABLE IF NOT EXISTS members(room TEXT REFERENCES rooms(id) ON DELETE CASCADE,person TEXT REFERENCES people(id),status TEXT NOT NULL,hand BOOLEAN NOT NULL DEFAULT FALSE,joined BIGINT NOT NULL,PRIMARY KEY(room,person));
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS connection_quality TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS quality_at BIGINT;
CREATE TABLE IF NOT EXISTS meeting_visits(
  room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, id UUID NOT NULL,
  person TEXT REFERENCES people(id), name TEXT, account BOOLEAN, opened_at BIGINT NOT NULL,
  PRIMARY KEY(room,id)
);
CREATE INDEX IF NOT EXISTS meeting_visits_recent ON meeting_visits(room,opened_at DESC,id);
CREATE TABLE IF NOT EXISTS meeting_attendance(
  room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, connection TEXT NOT NULL,
  media_room TEXT NOT NULL, person TEXT NOT NULL REFERENCES people(id), name TEXT NOT NULL,
  account BOOLEAN NOT NULL, joined_at BIGINT, left_at BIGINT,
  PRIMARY KEY(room,connection)
);
CREATE INDEX IF NOT EXISTS meeting_attendance_by_room ON meeting_attendance(room,joined_at,connection) WHERE joined_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendance_person_recent ON meeting_attendance(person,joined_at DESC) WHERE joined_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS rooms_host_created ON rooms(host,created DESC);
CREATE TABLE IF NOT EXISTS events(id BIGSERIAL PRIMARY KEY,room TEXT REFERENCES rooms(id) ON DELETE CASCADE,kind TEXT NOT NULL,actor TEXT NOT NULL,name TEXT NOT NULL,payload JSONB NOT NULL,created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS events_room_id ON events(room,id);
CREATE INDEX IF NOT EXISTS captions_by_room ON events(room,id) WHERE kind='transcript';
CREATE UNIQUE INDEX IF NOT EXISTS caption_segments ON events(room,actor,(payload->>'segment')) WHERE kind='transcript';
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE INDEX IF NOT EXISTS members_person ON members(person);
CREATE TABLE IF NOT EXISTS attachments(id TEXT PRIMARY KEY,room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,owner TEXT NOT NULL REFERENCES people(id),filename TEXT NOT NULL,size INTEGER NOT NULL,received INTEGER NOT NULL DEFAULT 0,ready BOOLEAN NOT NULL DEFAULT FALSE,created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS attachments_pending ON attachments(created) WHERE NOT ready;
ALTER TABLE attachments ADD COLUMN IF NOT EXISTS recipient TEXT REFERENCES people(id);
CREATE TABLE IF NOT EXISTS attachment_chunks(file_id TEXT NOT NULL REFERENCES attachments(id) ON DELETE CASCADE,start_byte INTEGER NOT NULL,content BYTEA NOT NULL,PRIMARY KEY(file_id,start_byte));
CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,hits INTEGER NOT NULL,reset BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS sso_nonces(id TEXT PRIMARY KEY,expires BIGINT NOT NULL);
${calendarSchema}
`;
