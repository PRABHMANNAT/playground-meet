export const calendarSchema = `
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 30;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS schedule_info jsonb NOT NULL DEFAULT '{}';
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS calendar_version integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS calendar_host_time ON rooms(host,scheduled_at) WHERE scheduled_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS calendar_invites (
 id text PRIMARY KEY, room text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, address text NOT NULL,
 person text REFERENCES people(id), response text NOT NULL DEFAULT 'pending', token_hash text UNIQUE,
 UNIQUE(room,address));
CREATE INDEX IF NOT EXISTS calendar_recipient ON calendar_invites(person,room);
CREATE TABLE IF NOT EXISTS calendar_verified (person text PRIMARY KEY REFERENCES people(id),email text UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS booking_profiles (person text PRIMARY KEY REFERENCES people(id), settings jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS booking_requests (id text PRIMARY KEY,host text NOT NULL REFERENCES people(id), starts bigint NOT NULL,
 minutes integer NOT NULL,label text NOT NULL,email text NOT NULL,name text NOT NULL,status text NOT NULL,
 room text REFERENCES rooms(id) ON DELETE SET NULL,policy integer NOT NULL, secret text UNIQUE NOT NULL);
CREATE INDEX IF NOT EXISTS booking_host_time ON booking_requests(host,starts);
ALTER TABLE booking_requests ADD COLUMN IF NOT EXISTS guest_note text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS booking_request_room ON booking_requests(room) WHERE room IS NOT NULL;
CREATE TABLE IF NOT EXISTS booking_links (
 secret text PRIMARY KEY, host text NOT NULL REFERENCES people(id), title text NOT NULL,
 minutes integer NOT NULL, zone text NOT NULL, used boolean NOT NULL DEFAULT false);
ALTER TABLE booking_links ADD COLUMN IF NOT EXISTS host_name text;
ALTER TABLE booking_requests ADD COLUMN IF NOT EXISTS link_secret text REFERENCES booking_links(secret);
CREATE TABLE IF NOT EXISTS calendar_notices (id bigserial PRIMARY KEY, person text NOT NULL REFERENCES people(id),
 message text NOT NULL, room text REFERENCES rooms(id) ON DELETE CASCADE, created bigint NOT NULL, seen boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS calendar_inbox ON calendar_notices(person,id DESC);
ALTER TABLE calendar_notices ADD COLUMN IF NOT EXISTS pushed boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS calendar_preferences(person text PRIMARY KEY REFERENCES people(id),settings jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS calendar_alerts(person text NOT NULL REFERENCES people(id),room text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
 starts bigint NOT NULL,offset_min integer NOT NULL, PRIMARY KEY(person,room,starts,offset_min));
CREATE TABLE IF NOT EXISTS calendar_notes(person text NOT NULL REFERENCES people(id),room text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, note text NOT NULL,PRIMARY KEY(person,room));
CREATE TABLE IF NOT EXISTS calendar_hidden (
 person text NOT NULL REFERENCES people(id) ON DELETE CASCADE,
 room text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, PRIMARY KEY(person,room));
CREATE INDEX IF NOT EXISTS calendar_hidden_room ON calendar_hidden(room);
CREATE TABLE IF NOT EXISTS calendar_push(person text NOT NULL REFERENCES people(id),endpoint text PRIMARY KEY,subscription jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS calendar_push_identity(singleton boolean PRIMARY KEY CHECK(singleton),public_key text NOT NULL,private_key text NOT NULL);
ALTER TABLE calendar_push ADD COLUMN IF NOT EXISTS session_hash text REFERENCES sessions(hash) ON DELETE CASCADE;
CREATE TABLE IF NOT EXISTS calendar_deliveries(notice bigint REFERENCES calendar_notices(id) ON DELETE CASCADE,
 endpoint text REFERENCES calendar_push(endpoint) ON DELETE CASCADE,next_attempt bigint NOT NULL,attempts integer NOT NULL DEFAULT 0,
 PRIMARY KEY(notice,endpoint));
CREATE INDEX IF NOT EXISTS calendar_delivery_queue ON calendar_deliveries(next_attempt);
CREATE TABLE IF NOT EXISTS calendar_jobs(person text REFERENCES people(id),room text REFERENCES rooms(id) ON DELETE CASCADE,
 starts bigint NOT NULL,offset_min integer NOT NULL,due bigint NOT NULL, PRIMARY KEY(person,room,starts,offset_min));
CREATE INDEX IF NOT EXISTS calendar_jobs_due ON calendar_jobs(due);
CREATE OR REPLACE FUNCTION calendar_refresh_jobs(target text) RETURNS void LANGUAGE plpgsql AS $jobs$
BEGIN
 DELETE FROM calendar_jobs WHERE room=target;
 INSERT INTO calendar_jobs(person,room,starts,offset_min,due)
 SELECT DISTINCT recipients.person,r.id,r.scheduled_at,m.value::integer,r.scheduled_at-m.value::bigint*60000
 FROM rooms r CROSS JOIN LATERAL (SELECT r.host AS person UNION SELECT i.person FROM calendar_invites i
 WHERE i.room=r.id AND i.person IS NOT NULL AND i.response='accepted') recipients
 JOIN people p ON p.id=recipients.person AND p.account
 LEFT JOIN calendar_preferences prefs ON prefs.person=p.id
 CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(nullif(r.schedule_info->'reminders','null'::jsonb),prefs.settings->'minutes','[15,5,1,0]'::jsonb)) m
 WHERE r.id=target AND NOT r.ended AND r.scheduled_at>=extract(epoch FROM now())*1000-60000
 AND NOT coalesce((prefs.settings->>'dnd')::boolean,false) ON CONFLICT DO NOTHING;
END $jobs$;
CREATE OR REPLACE FUNCTION calendar_room_changed() RETURNS trigger LANGUAGE plpgsql AS $jobs$
BEGIN PERFORM calendar_refresh_jobs(NEW.id); RETURN NEW; END $jobs$;
CREATE OR REPLACE TRIGGER calendar_room_jobs AFTER INSERT OR UPDATE OF scheduled_at,schedule_info,ended ON rooms
 FOR EACH ROW WHEN (NEW.scheduled_at IS NOT NULL) EXECUTE FUNCTION calendar_room_changed();
CREATE OR REPLACE FUNCTION calendar_recipient_changed() RETURNS trigger LANGUAGE plpgsql AS $jobs$
BEGIN PERFORM calendar_refresh_jobs(NEW.room); RETURN NEW; END $jobs$;
CREATE OR REPLACE TRIGGER calendar_recipient_jobs AFTER INSERT OR UPDATE OF person,response ON calendar_invites
 FOR EACH ROW WHEN (NEW.person IS NOT NULL) EXECUTE FUNCTION calendar_recipient_changed();
CREATE OR REPLACE FUNCTION calendar_settings_changed() RETURNS trigger LANGUAGE plpgsql AS $jobs$
BEGIN PERFORM calendar_refresh_jobs(r.id) FROM rooms r WHERE NOT ended AND scheduled_at>=extract(epoch FROM now())*1000-60000 AND
 (host=NEW.person OR EXISTS(SELECT 1 FROM calendar_invites i WHERE i.room=r.id AND i.person=NEW.person AND i.response='accepted'));
 RETURN NEW; END $jobs$;
CREATE OR REPLACE TRIGGER calendar_settings_jobs AFTER INSERT OR UPDATE ON calendar_preferences FOR EACH ROW EXECUTE FUNCTION calendar_settings_changed();
ALTER TABLE booking_requests ADD COLUMN IF NOT EXISTS guest_zone text;
ALTER TABLE booking_requests ADD COLUMN IF NOT EXISTS event_zone text;
ALTER TABLE calendar_invites ADD COLUMN IF NOT EXISTS booking_guest boolean NOT NULL DEFAULT false;
UPDATE calendar_invites i SET booking_guest=true FROM booking_requests b WHERE i.room=b.room AND b.link_secret IS NOT NULL AND NOT i.booking_guest AND i.person IS NOT NULL AND (SELECT count(*) FROM calendar_invites WHERE room=b.room)=1;
ALTER TABLE calendar_invites ADD COLUMN IF NOT EXISTS mail_declined boolean NOT NULL DEFAULT false;
UPDATE calendar_invites SET mail_declined=true WHERE response='declined' AND NOT mail_declined;
CREATE TABLE IF NOT EXISTS mail_contacts(person text PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,email text NOT NULL,zone text);
CREATE TABLE IF NOT EXISTS mail_challenges(person text PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
 email text NOT NULL,proof text NOT NULL,expires bigint NOT NULL,attempts integer NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mail_occurrences(room text PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
 scope text NOT NULL,live_at bigint,checked bigint NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mail_outbox(
 id text PRIMARY KEY,scope text NOT NULL,room text REFERENCES rooms(id) ON DELETE CASCADE,
 booking text REFERENCES booking_requests(id) ON DELETE CASCADE,
 recipient text NOT NULL,reference text NOT NULL,kind text NOT NULL,starts bigint NOT NULL,
 version integer NOT NULL,due bigint NOT NULL,status text NOT NULL DEFAULT 'queued',
 attempts integer NOT NULL DEFAULT 0,next_attempt bigint NOT NULL,lease_until bigint,first_attempt bigint,
 provider_id text UNIQUE,error text,created bigint NOT NULL,updated bigint NOT NULL,
 previous bigint,series_count integer, payload text,action_hash text,action_person text,rotation text);
CREATE INDEX IF NOT EXISTS mail_due ON mail_outbox(scope,next_attempt,due) WHERE status IN ('queued','sending');
CREATE INDEX IF NOT EXISTS mail_room ON mail_outbox(room);
CREATE INDEX IF NOT EXISTS mail_booking ON mail_outbox(booking);
CREATE UNIQUE INDEX IF NOT EXISTS mail_action ON mail_outbox(action_hash);
CREATE TABLE IF NOT EXISTS mail_mutes(room text REFERENCES rooms(id) ON DELETE CASCADE,recipient text,PRIMARY KEY(room,recipient));
CREATE TABLE IF NOT EXISTS mail_suppressed(recipient text PRIMARY KEY,reason text NOT NULL,created bigint NOT NULL);
CREATE TABLE IF NOT EXISTS mail_events(id text PRIMARY KEY,provider_id text NOT NULL,kind text NOT NULL,created bigint NOT NULL);
CREATE INDEX IF NOT EXISTS mail_provider ON mail_events(provider_id);
CREATE TABLE IF NOT EXISTS calendar_migrations(version integer PRIMARY KEY);
DO $jobs$ BEGIN
 IF NOT EXISTS(SELECT FROM calendar_migrations WHERE version=1) THEN
 PERFORM calendar_refresh_jobs(id) FROM rooms WHERE NOT ended AND scheduled_at>=extract(epoch FROM now())*1000;
 INSERT INTO calendar_migrations VALUES(1);
 END IF; END $jobs$;
`;
