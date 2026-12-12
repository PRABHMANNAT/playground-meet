import { query } from '@/lib/db';
import { digest, opaqueId } from '@/lib/ids';
import {
  googleConfig,
  googleIdentity,
  googleRedirect,
  GoogleAccountError,
  readGoogleFlow,
  resolveGoogleAccount,
} from '@/lib/google-auth';
import { createSession, currentPerson, revokeSession } from '@/lib/session';

export async function GET(req: Request) {
  const config = googleConfig();
  if (!config) return googleRedirect(null, 'unavailable');
  const flow = await readGoogleFlow(config);
  const params = new URL(req.url).searchParams;
  if (flow?.workspaceChallenge && process.env.VERCEL_ENV === 'production') {
    const target = new URL('https://tryplayground.net/auth/google/callback');
    const code = params.get('code');
    if (flow.state === params.get('state') && code && code.length <= 4096 && !params.has('error')) {
      try {
        const identity = await googleIdentity(config, flow, code);
        if (identity.email) {
          const ticket = opaqueId();
          await query(
            `WITH expired AS (DELETE FROM pg_workspace_google_codes WHERE expires_at <= now())
             INSERT INTO pg_workspace_google_codes(code_hash,challenge,subject,email,expires_at)
             VALUES ($1,$2,$3,$4,now()+interval '90 seconds')`,
            [digest(ticket), flow.workspaceChallenge, identity.subject, identity.email],
          );
          target.searchParams.set('code', ticket);
        }
      } catch {
        // Return without a ticket so the workspace can offer a retry.
      }
    }
    const response = await googleRedirect(flow);
    response.headers.set('Location', target.href);
    return response;
  }
  if (!flow || flow.state !== params.get('state')) return googleRedirect(flow, 'retry');
  if (params.get('error') === 'access_denied') return googleRedirect(flow, 'cancelled');
  const code = params.get('code');
  if (!code || code.length > 4096) return googleRedirect(flow, 'retry');

  try {
    const identity = await googleIdentity(config, flow, code);
    const id = await resolveGoogleAccount(identity, await currentPerson());
    await revokeSession();
    await createSession(id);
    return googleRedirect(flow);
  } catch (error) {
    return googleRedirect(flow, error instanceof GoogleAccountError ? error.message : 'retry');
  }
}
