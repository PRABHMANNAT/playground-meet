# Local development

Install Node 22+ and Git. `npm ci` installs the locked dependencies. Copy `.env.example` to `.env.local`; leave DATABASE_URL absent to use `.data/meet`. Obtain LiveKit only from [official releases](https://github.com/livekit/livekit/releases). Run `livekit-server --dev --bind 127.0.0.1` separately, then `npm run dev`.

Use http://localhost:3000, matching APP_URL. Opening http://127.0.0.1:3000 while APP_URL is localhost displays the page but rejects writes intentionally. Local development is loopback-only by default. To test a physical phone, use trusted HTTPS and a network-accessible LiveKit host; plain HTTP on a LAN IP cannot access the camera in modern browsers.

The local LiveKit development API key is devkey and secret is secret. They are public development defaults, not credentials for any deployed service. Production refuses them. A local test-only environment can set PLAYGROUND_SSO_SECRET to at least 32 random characters to exercise SSO.

PGlite creates its directory on first request. Initial startup may take a few seconds. Stop the Node process before copying the database directory. Never open the same PGlite directory from a second application process; use a separate DATABASE_PATH for tests that instantiate their own database.

Guest sessions expire after seven days. Register from the homepage before expiry to keep ownership across devices. Tests create explicitly named local rooms and accounts; use a disposable test database if you do not want these mixed with development data.

## Meeting administrator

With the app stopped for an embedded PGlite database, set `MEET_ADMIN_PASSWORD` to a generated password of at least 24 characters and run `npm run admin:provision -- <username> "<display name>"` once for each new administrator. The command creates a separate account and stores a password hash. Use `--update-password` to rotate the password of an existing administrator. Clear the password from your environment after running the command. For a loopback-only setup with embedded PGlite, `--local` permits passwords of at least 11 characters.

Open `/admin` to sign in and review attendance and link opens. Link tracking starts when the updated app runs. Attendance also requires the signed LiveKit webhook. For local LiveKit, set `webhook.api_key` to `devkey` and `webhook.urls` to a list containing `http://127.0.0.1:3000/api/livekit/webhook` in the media server configuration. Production uses its own signing key and HTTPS endpoint.

## Google sign-in

Create a **Web application** OAuth client in Google Cloud and register the exact callback URL for the app. For a local instance on port 5179, use `http://localhost:5179/api/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` and restart the app. If the consent screen is in testing mode, add the Google accounts you intend to use to its test users. [Google OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

**Continue with Google** is available from Welcome back and Create an account. Meet uses the provider's verified account ID to sign in to a regular account. Administrators sign in at `/admin` with their username and password.

Open `/api/auth/google` on the running app to check whether both settings are loaded. It returns `{"available":true}` once they are. If Google shows `redirect_uri_mismatch`, check that the registered callback matches the hostname, port, and path you used to open Meet.

## Verify captions

Use a separate local test server and an empty `DATABASE_PATH` directory. Set `TEST_BASE_URL` to the same origin as `APP_URL`. The browser checks use Playwright Chromium.

- Run `node tests/browser/transcript.mjs` to create a disposable meeting with 106 captions. It checks mobile layout, search, unauthorized access, duplicate retries, a late Hindi caption and all four downloads.
- Run `node tests/browser/speech.mjs .local/clips.json` to measure word error rate and decoding time for the speech workers. Supply a JSON array of objects such as `{"file":"clip.wav","language":"hi","text":"कल मिलेंगे।"}`. Paths are relative to the manifest. Use short mono clips with language `en` or `hi`. An optional final argument selects `parakeet`, `base`, `small` or `indic`. The script logs decoded speech, so use non-sensitive test recordings.
- For microphone checks, opt in with two browsers, one for each language. Speak a quiet reply, switch microphones, mute and resume, and end during the last sentence. Confirm that each speaker appears once per phrase and that the first and last lines survive export.

### Reference run

A local Chromium run used the first ten clips lasting 3–10 seconds from each of two public dataset shards. The English clips contain one reader. The script compares whole clips with normalized reference words, preserving Devanagari vowel marks. These checks exclude microphone processing, call noise, endpoint detection and network delay.

| Source | Fast model | Whisper Small |
| --- | --- | --- |
| [Australian English, train shard 00000](https://huggingface.co/datasets/ablmontazer/australian-english-speech/tree/09832a4995f2c4e42fb3302009fefa3754428289/data) | Parakeet, 12 edits / 172 words | 10 / 172 |
| [Google FLEURS, Hindi test](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/parquet-data/hi_in) | IndicConformer, 16 edits / 178 words | 107 / 178 |

Whisper Small ran slower than playback on the test machine. Keep the fast models as defaults and repeat the benchmark with representative meeting audio before drawing conclusions about a particular accent or device.

## Common issues

- **503 calling not configured:** check all LIVEKIT_* settings and restart Next.js.
- **403 origin not allowed:** match the address-bar origin and APP_URL exactly.
- **No microphone/camera:** grant permission deliberately; close another application using the device. Joining muted is supported.
- **No sound on mobile:** if the browser blocks playback, tap **Enable meeting audio** (the speaker button in the meeting header).
- **Works locally but not remotely:** localhost URLs are not reachable from another device. Configure public WSS, certificates and media firewall/TURN routes.
- **Room ended:** start a new meeting; ended rooms cannot issue new tokens.
- **Unsaved notes:** drafts remain in sessionStorage per room/user in that tab. Copy the draft before loading a newer shared revision.
