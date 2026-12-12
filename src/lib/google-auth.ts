import 'server-only';
import { verifyMailbox } from './calendar/store';
import { quickBookingHandle } from './calendar/model';

import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { allowedOrigins, appOrigin } from './app-url';
import { HttpError, invariant } from './errors';
import { transaction } from './db';
import { opaqueId } from './ids';
import type { Person } from './types';

const flowCookie = 'pg_meet_google_flow';
const path = '/api/auth/google';
const flowAudience = 'playground-meet:google-flow';
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const lifetime = 600;

export const googleMode = z.enum(['login', 'register']);
export const googleReturnPage = z.union([
  z.enum(['/', '/meetings', '/schedule']),
  z.string().refine((page) => page.startsWith('/book/') && quickBookingHandle.test(page.slice(6))),
]);
const flowSchema = z.object({
  mode: googleMode,
  returnPage: googleReturnPage,
  origin: z.string(),
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  workspaceChallenge: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
type Flow = z.infer<typeof flowSchema>;

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}
type Config = NonNullable<ReturnType<typeof googleConfig>>;

function signingKey(config: Config) {
  return createHash('sha256').update(flowAudience).update(config.clientSecret).digest();
}

function callbackUrl(origin: string) {
  return origin + path + '/callback';
}

function cookieOptions(origin: string, maxAge: number) {
  return {
    path,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: origin.startsWith('https:'),
    maxAge,
  };
}

export async function startGoogle(
  config: Config,
  input: Omit<Flow, 'state' | 'nonce' | 'verifier'>,
) {
  const flow: Flow = {
    ...input,
    state: opaqueId(),
    nonce: opaqueId(),
    verifier: opaqueId() + opaqueId(),
  };
  const challenge = createHash('sha256').update(flow.verifier).digest('base64url');
  const proof = await new SignJWT(flow)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(flowAudience)
    .setExpirationTime(`${lifetime}s`)
    .sign(signingKey(config));
  (await cookies()).set(flowCookie, proof, cookieOptions(flow.origin, lifetime));

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: callbackUrl(flow.origin),
    scope: 'openid profile email',
    prompt: 'select_account',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

export async function readGoogleFlow(config: Config) {
  const proof = (await cookies()).get(flowCookie)?.value;
  if (!proof) return null;
  try {
    const { payload } = await jwtVerify(proof, signingKey(config), {
      algorithms: ['HS256'],
      audience: flowAudience,
      requiredClaims: ['exp'],
    });
    const flow = flowSchema.parse(payload);
    return allowedOrigins().has(flow.origin) ? flow : null;
  } catch {
    return null;
  }
}

export async function googleRedirect(flow: Flow | null, result?: string) {
  const origin = flow?.origin ?? appOrigin();
  const url = new URL(flow?.returnPage ?? '/', origin);
  if (result) {
    url.searchParams.set('google', result);
    if (flow?.mode === 'register') url.searchParams.set('account', 'register');
  }
  (await cookies()).set(flowCookie, '', cookieOptions(origin, 0));
  return NextResponse.redirect(url, {
    status: 303,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

export async function googleIdentity(config: Config, flow: Flow, code: string) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: callbackUrl(flow.origin),
      grant_type: 'authorization_code',
      code_verifier: flow.verifier,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Google token exchange failed.');
  const { id_token } = z.object({ id_token: z.string().max(8192) }).parse(await response.json());
  const { payload } = await jwtVerify(id_token, keys, {
    algorithms: ['RS256'],
    audience: config.clientId,
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
    maxTokenAge: lifetime,
    clockTolerance: 15,
  });
  invariant(
    payload.nonce === flow.nonce && (payload.azp === undefined || payload.azp === config.clientId),
    401,
    'Google identity could not be verified.',
  );
  const subject = z.string().min(1).max(255).parse(payload.sub);
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 60) : '';
  return {
    subject,
    name: name || 'Google user',
    ...(payload.email_verified === true &&
    typeof payload.email === 'string' &&
    z.email().safeParse(payload.email).success
      ? { email: payload.email.toLowerCase() }
      : {}),
  };
}

export class GoogleAccountError extends HttpError {}

export async function resolveGoogleAccount(
  identity: Awaited<ReturnType<typeof googleIdentity>>,
  person: Person | null,
) {
  return transaction(async (db) => {
    const [account] = (
      await db.query<{ person: string; admin: boolean; suspended: boolean }>(
        `SELECT g.person, p.suspended_at IS NOT NULL AS suspended,
           EXISTS(SELECT 1 FROM meet_admin a WHERE a.person=g.person) AS admin
         FROM meet_google_identities g JOIN people p ON p.id=g.person WHERE g.subject=$1`,
        [identity.subject],
      )
    ).rows;
    if (account?.admin) throw new GoogleAccountError(403, 'admin');
    if (account?.suspended) throw new GoogleAccountError(403, 'suspended');
    if (account) {
      await verifyMailbox(db, account.person, identity.email);
      return account.person;
    }

    const [guest] =
      !person || person.account
        ? []
        : (
            await db.query<{ id: string }>(
              `SELECT id FROM people WHERE id=$1 AND NOT account
               AND NOT EXISTS(SELECT 1 FROM meet_admin WHERE person=$1) FOR UPDATE`,
              [person.id],
            )
          ).rows;
    const id = guest?.id ?? opaqueId();
    if (guest) {
      await db.query('UPDATE people SET account=TRUE,name=$2 WHERE id=$1', [id, identity.name]);
    } else {
      await db.query('INSERT INTO people(id,name,account) VALUES($1,$2,TRUE)', [id, identity.name]);
    }
    const linked = await db.query(
      'INSERT INTO meet_google_identities(subject,person) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING person',
      [identity.subject, id],
    );
    if (!linked.rows.length) throw new GoogleAccountError(409, 'retry');
    await verifyMailbox(db, id, identity.email);
    return id;
  });
}
