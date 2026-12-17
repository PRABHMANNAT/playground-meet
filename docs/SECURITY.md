# Security model and known boundaries

## Trust and identity

Guest sessions are authenticated anonymous identities, not verified real-world identities. Knowing a meeting link is not admission when the lobby is enabled. The server generates opaque identity/session IDs; it never accepts a client-provided host flag or participant ID as the actor. Password accounts provide persistent identity with salted scrypt hashes; email verification and password-reset mail are intentionally not implemented because no email service is configured. For an existing Playground user base, prefer the signed SSO exchange.

Sessions are HttpOnly, SameSite=Lax, secure in production and revocable in the database. Only hashes are persisted. Accounts preserve a current guest’s identity during registration. Seven-day sessions do not silently become permanent. Signing out revokes that cookie; it does not remotely erase copies of meeting content or other signed-in devices.

## Authorization

Room snapshots filter direct chat before selecting recent events. Attachment previews, downloads and byte ranges check the same sender-or-recipient restriction in addition to room membership.

Each token, snapshot, command and summary request checks server-side room membership. Host-only commands are checked inside the room transaction. Notes use a revision compare-and-swap; votes are keyed by authenticated identity. Roles are not trusted from LiveKit metadata or data packets. Media JWTs include one room and identity, no roomAdmin grant, and no publish-data permission. Chat/collaboration travels through the authenticated API.

Mutations reject missing and foreign Origin headers. APP_URL must be a trusted fixed deployment value. The browser policy denies framing and allows first-party geolocation on the meeting page for user-confirmed map pins; user-controlled review URLs require HTTPS. React escapes chat/notes; no user HTML is injected. JSON bodies and event fields are bounded. Database calls are parameterized. Persistent counters provide basic request limits; deploy a reverse-proxy/IP limiter for anonymous abuse prevention. Creating new guest identities can bypass identity-specific limits.

## Media boundaries

WebRTC transport is encrypted. End-to-end media encryption is not implemented. The LiveKit operator is trusted. Host mute never remotely unmutes a person. A removed identity cannot request a fresh token or collaboration data. Previously issued self-hosted LiveKit tokens can remain cryptographically valid for two minutes; signed participant-joined webhooks evict revoked identities but may allow a brief connection before processing. Use a provider with token revocation or stronger admission infrastructure if zero-window revocation is mandatory.

The generated production setup requires the webhook. Test the rejection/reconnect path after deployment. A failed media-control RPC returns an explicit warning; saved access policy does not falsely report confirmed media disconnection.

## Data and operations

Private notes stay in sessionStorage in the current tab. Shared notes are visible to admitted meeting members and edits require current presenter permission. Stopping a share removes that note from room state and subsequent exports. Direct chat is scoped to the sender and recipient. PGlite must not be exposed as a filesystem or shared between workers. Postgres should remain on a private service network. Backups contain sensitive meeting data and need appropriate access controls.

CSP allows inline scripts/styles for Next.js hydration and Motion. Production hardening can add per-request nonces and remove unsafe-eval (currently retained for development compatibility). This is not a claim of an independent security audit. No secrets belong in NEXT_PUBLIC_ variables, Git, screenshots, or client logs.

Report security findings privately to the repository owner; avoid posting credentials or private meeting content in a public issue.

## Transactional email

The From and Reply-To addresses are pinned to contact@tryplayground.net. Give the runtime a sending-only key restricted to the verified domain. Use separate preview databases and secrets. Production jobs require production mode and the intended HTTPS origin. Each message has a single recipient. Verified calendar addresses take precedence over separate notification contacts, and public booking input cannot accept a member’s invitation.

A six-digit challenge is bound to the current person, stored as a keyed digest and consumed once within ten minutes. Five guesses are allowed. Verification never links an invitation or changes login. Address and source quotas limit challenges and bookings. Delivery limits count individual messages across repeats (500 per organiser and 40 per mailbox per hour). Disable link and open tracking. Email actions expire after 14 days and use a fragment and digest independent of the manual RSVP and reservation secrets. Reading a link never changes state. A changed invitation owner or manual token invalidates old actions.

Restrict database access like access to the mail provider. The pending retry body contains recipient data and scoped links until the job finishes or is invalidated. Operational results use mailbox digests, provider IDs and generic errors. Signed Svix events are deduplicated by message ID. Bounces and complaints suppress future sends by address digest. Inspect aggregate counts and provider status without logging bodies, links, headers or addresses.
