# Deploy Playground Meet on Vercel

Import [PRABHMANNAT/playground-meet](https://github.com/PRABHMANNAT/playground-meet) in Vercel, select **Next.js**, leave Root Directory at the repository root, and use Node.js **24.x**. The committed `vercel.json` runs `npm ci` and `npm run build`; no static export, output directory override, Docker container or catch-all rewrite is needed.

## Required services and environment variables

The Next.js UI and API run on Vercel. Persistent data lives in an external PostgreSQL database, and audio/video use an external LiveKit server (LiveKit Cloud or your own server). Vercel does not run the included Docker Compose services. Importing the repository alone does not provision these services.

Set the following in Vercel Project Settings → Environment Variables for each environment you intend to use:

| Variable                | Value                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | A PostgreSQL connection URL reachable from Vercel. Use your provider's pooled URL and its recommended TLS settings, e.g. `?sslmode=require`. Neon can be connected through Vercel Marketplace. |
| `LIVEKIT_URL`           | The browser-reachable `wss://` URL of your LiveKit server.                                                                                                                                     |
| `LIVEKIT_API_KEY`       | The API key from that LiveKit project.                                                                                                                                                         |
| `LIVEKIT_API_SECRET`    | The matching secret; development defaults are rejected in production.                                                                                                                          |
| `APP_URL`               | Optional for Vercel's assigned domains. Set to the exact HTTPS origin when using a custom domain, e.g. `https://meet.example.com`. No trailing path.                                           |
| `LIVEKIT_INTERNAL_URL`  | Optional HTTPS server API URL if different from the public LiveKit endpoint. Omit on Vercel for LiveKit Cloud; do not copy `http://localhost:7880` from local development.                     |
| `PLAYGROUND_SSO_SECRET` | Optional, only for the signed Playground SSO integration.                                                                                                                                      |

Keep credentials in Vercel, never in Git or client-side `NEXT_PUBLIC_` variables. Use separate preview/production databases and LiveKit projects where practical. Redeploy after changing variables. Enable Vercel's automatically exposed system environment variables (the default) so assigned preview and production domains are recognized. `APP_URL` sets the application's base origin. Exact deployment, branch and project production origins are also accepted for API writes on Vercel. Arbitrary `*.vercel.app` origins and forwarded host headers are not trusted.

Vercel must have `DATABASE_URL`; local PGlite disk storage is deliberately disabled there because instances cannot share a persistent local database. Schema initialization is lazy and serialized across instances. A small connection pool is reused within each instance. Failed initialization can retry on the next request. Choose a Vercel function region close to your database and use a pooled connection URL to limit database connections across instances.

## Provision production administrators

The production database has its own accounts. An administrator created against local PGlite can only sign in to that local instance.

1. From the repository root, verify that the current shell's `DATABASE_URL` points to the production PostgreSQL database used by the Vercel project. Stop if the connection setting is missing or points to a different environment.
2. Set `MEET_ADMIN_PASSWORD` in that shell to a unique, generated password of at least 24 characters. Run `npm run admin:provision -- <username> "<display name>"` once per administrator. The script stores a password hash and rejects an existing username.
3. Clear `MEET_ADMIN_PASSWORD` and supply the password privately to the account owner. Verify username and password sign-in at [the production admin page](https://meet.tryplayground.net/admin). Production account provisioning takes effect immediately.

To rotate an existing administrator's password, run the same command with `--update-password`. Rotation invalidates the administrator's current sessions. [Local administrator setup](LOCAL-DEVELOPMENT.md#meeting-administrator)

## Google sign-in for public accounts

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as server environment variables and redeploy if either changes. In Google Cloud, open **Google Auth Platform → Clients** and select the web application client whose ID matches `GOOGLE_CLIENT_ID`. Add these exact entries under **Authorized redirect URIs** and save. [Google OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

- `https://meet.tryplayground.net/api/auth/google/callback`
- `https://playground-meet.vercel.app/api/auth/google/callback`

Meet sends Google the callback on the same hostname where sign-in began. The homepage URL alone does not authorize the callback. When connecting a new hostname, register its full callback before offering Google sign-in there. An update to Google's redirect list takes effect without a Vercel redeploy.

Verify **Continue with Google** on each hostname and confirm that Google returns you signed in on the same hostname. The `/api/auth/google` check only shows whether the credentials are loaded. If Google reports `redirect_uri_mismatch`, check the exact scheme, hostname and path in **Authorized redirect URIs**. [Google's redirect error reference](https://developers.google.com/identity/protocols/oauth2/web-server#authorization-errors-redirect-uri-mismatch)

## Invitations and routes

Set `MEET_PUBLIC_URL` to `https://meet.tryplayground.net` in Vercel Production and redeploy to use the custom domain for shared links. This variable sets the public origin for invitations and page metadata. If it is unset, links use the application's base origin. Both domains can continue accepting existing invitations if they remain attached to the deployment.

New meeting invites use this format.

```text
https://<your-domain>/playground-meet/abcdef-123456-fedcba
https://<your-domain>/playground-meet/abcdef-123456-fedcba/recap
```

The path always contains `playground-meet`. Copied meeting invites omit query strings, fragments and recap suffixes. Join accepts a code, an invite URL, a relative path, or a previously shared `/room/<code>` URL. Old `/room/...` routes permanently redirect to their new equivalents, retaining query parameters.

## Verify after deploying

1. Visit `/api/health`: expect `status: "ok"` and `callingConfigured: true`. This confirms database access and secure media configuration; it does not prove LiveKit reachability or successful media transport.
2. Create a meeting, copy its invite, and verify that it contains `/playground-meet/` and opens the preview directly after a refresh.
3. Open the invite in another browser, enter a different name, request admission, and admit that guest as host. Check video, audio, screen sharing and reconnect from two networks.
4. Check Meetings, Help, Privacy, recent meeting links, end-for-all, recap and summary download. Open an old `/room/<code>` URL and verify its redirect.
5. Configure LiveKit's signed webhook to `https://<your-domain>/api/livekit/webhook` for removed-participant enforcement. It must be reachable by LiveKit; account-level Vercel Deployment Protection can block external guests and webhooks. Choose appropriate protection settings for your intended audience in Vercel.

Local automated link verification:

```sh
npm run typecheck
npm test
npm run build
# With the app running and its database/LiveKit configured:
npm run test:links
npm run test:integration
```

This setup does not purchase hosting or enable billing. Review your providers' limits before public use. The existing [Docker deployment](DEPLOYMENT.md) remains available for a host you control.

## Meeting email

1. Verify **tryplayground.net** in [Resend](https://resend.com/docs/dashboard/domains/introduction). The GoDaddy contact alias handles replies. The authoritative nameservers were ns1.vercel-dns.com and ns2.vercel-dns.com at setup. Recheck delegation before edits. Copy the exact provider-issued DKIM selector and TXT value plus return-path MX and SPF TXT into the authoritative zone. No provider-specific record values ship here. Preserve the existing root GoDaddy MX, single root SPF and reject DMARC policy. Check relaxed SPF or DKIM alignment with the root From domain. Disable click rewriting and open tracking.
2. In Production only set `MEET_PUBLIC_URL=https://meet.tryplayground.net`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, an independent random `MEET_MAIL_SECRET` (at least 32 characters), and a separate random `CRON_SECRET`. The exact sender and reply defaults are in .env.example. Configure [signed Resend events](https://resend.com/docs/webhooks/verify-webhooks-requests) for email.delivered, email.bounced and email.complained at `https://meet.tryplayground.net/api/mail/webhook`. Configure the matching LiveKit project to sign participant_joined, participant_left and room_finished for `https://meet.tryplayground.net/api/livekit/webhook`.
3. The project team uses Pro. [Minute cron requires Pro or Enterprise](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing). The production schedule in vercel.json calls GET /api/schedule/dispatch every minute. Verify successive authenticated invocations, zero failures and no growing overdue queue. A missing or incorrect bearer returns 403. On hosts without minute cron, remove that schedule and use one trusted runner such as [cron-job.org](https://cron-job.org/en/faq/) every minute at `GET https://meet.tryplayground.net/api/schedule/dispatch` with `Authorization: Bearer <CRON_SECRET>` in a private header. Never include credentials in URLs or run two schedulers.
4. After approval, set `MEET_MAIL_MODE=live` and deploy. Use two controlled inboxes for a booking over one hour ahead. Close browsers, check private confirmations, both reminder pairs, then join as host and verify one live notice per inbox, authenticated headers, working replies and delivery events. Check for eight deliveries. Separately check mutes and cancellation.
5. To include pre-existing future meetings, run `npm run mail:backfill` in a trusted shell with the target database and runtime variables (including NODE_ENV=production for live). Review the rollback-only count before `npm run mail:backfill -- --apply`. This enables future offsets and live detection without historical confirmations. Repeat runs skip existing jobs. For PGlite stop the app first.
6. Set `MEET_MAIL_MODE=disabled` and redeploy to stop sending without interrupting calls, calendars or push. Inspect outstanding work before re-enabling. Existing jobs remain subject to eligibility and expiry checks.
