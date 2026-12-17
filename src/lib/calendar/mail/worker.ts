import { after } from 'next/server';
import { createHmac } from 'node:crypto';
import { query, transaction } from '../../db';
import { digest } from '../../ids';
import { limit } from '../../rate-limit';
import { publicOrigin } from '../../app-url';
import { minute } from '../model';
import { mode, scope } from './config';
import { recipients, reminder, type Kind } from './planner';
import { render } from './template';
import { submit, SendFailure } from './provider';

export type Job = {
  id: string;
  room: string | null;
  booking: string | null;
  reference: string;
  recipient: string;
  kind: Kind;
  starts: string;
  due: string;
  version: number;
  attempts: number;
  payload: string | null;
  previous: string | null;
  series_count: number | null;
  rotation: string | null;
  action_person: string | null;
  created: string;
  first_attempt: string;
};
export function dispatchSoon() {
  if (mode() !== 'disabled')
    after(async () => {
      await dispatchMail().catch(() => {});
    });
}
async function claim() {
  const now = Date.now();
  return (
    await query<Job>(
      `WITH candidate AS (SELECT id FROM mail_outbox WHERE scope=$1 AND due<=$2 AND next_attempt<=$2
 AND (status='queued' OR (status='sending' AND lease_until<=$2)) ORDER BY due,id LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE mail_outbox m SET status='sending',lease_until=$3,updated=$2,first_attempt=coalesce(first_attempt,$2),attempts=attempts+1
 FROM candidate c WHERE m.id=c.id RETURNING m.*`,
      [scope(), now, now + 60000],
    )
  )[0];
}

async function prepare(j: Job) {
  return transaction(async (db) => {
    const now = Date.now();
    const [lock] = (
      await db.query(
        `SELECT id FROM mail_outbox WHERE id=$1 AND scope=$2 AND status='sending' AND attempts=$3
 AND NOT EXISTS(SELECT FROM mail_suppressed WHERE recipient=$4) AND (NOT $5 OR NOT EXISTS(SELECT FROM mail_mutes WHERE recipient=$4 AND room=$6)) FOR UPDATE`,
        [j.id, scope(), j.attempts, j.recipient, reminder(j.kind), j.room],
      )
    ).rows;
    if (!lock || now - Number(j.first_attempt) >= 23 * 3600000 || j.attempts > 6) return;
    const r = (await recipients(db, j)).find(
      (r) => digest(r.email) === j.recipient && r.reference === j.reference,
    );
    if (!r || r.suspended || r.declined || r.start !== Number(j.starts)) return;
    if (j.room) {
      if (j.kind === 'cancelled' ? !r.cancelled : r.ended || r.status === 'cancelled') return;
      if (j.kind !== 'cancelled' && j.kind !== 'emailLive' && r.start <= now) return;
    } else if (r.status !== (j.kind === 'withdrawn' ? 'cancelled' : j.kind) || r.start <= now)
      return;
    if (
      reminder(j.kind) &&
      (now - Number(j.due) > 3 * minute ||
        r.settings?.[j.kind as 'email60' | 'email15' | 'emailLive'] === false)
    )
      return;
    if (j.payload)
      return j.version === r.version ? { payload: j.payload, host: r.host } : undefined;
    const origin = publicOrigin(),
      token = createHmac('sha256', process.env.MEET_MAIL_SECRET || 'mock')
        .update('meeting-actions:' + j.id)
        .digest('base64url');
    const payload = JSON.stringify(
      render(
        r,
        j.kind,
        j.room,
        origin,
        origin + '/meeting-email#' + token,
        now,
        j.previous ? Number(j.previous) : null,
        j.series_count ?? 1,
      ),
    );
    await db.query(
      'UPDATE mail_outbox SET payload=$2,action_hash=$3,rotation=$4,version=$5,action_person=$6 WHERE id=$1',
      [j.id, payload, j.room ? digest(token) : null, r.rotation, r.version, r.person],
    );
    return { payload, host: r.host };
  });
}
async function deliver(j: Job) {
  let status = 'skipped',
    provider: string | null = null,
    error: string | null = null,
    next = Date.now();
  try {
    const ready = await prepare(j);
    if (ready) {
      if (!j.payload) {
        await limit('mail-host:' + ready.host, 500, 3600000);
        await limit('mail-to:' + j.recipient, 40, 3600000);
      }
      provider = await submit(j.id, ready.payload);
      status = mode() === 'mock' ? 'mocked' : 'accepted';
    }
  } catch (e) {
    const rate = e instanceof Error && 'status' in e && e.status === 429;
    const retry = !rate && (!(e instanceof SendFailure) || e.retry) && j.attempts < 6;
    error = rate ? 'quota' : retry ? 'temporary' : 'rejected';
    status = retry ? 'queued' : 'failed';
    next += Math.max(
      e instanceof SendFailure ? e.wait : 0,
      Math.round((1 + Math.random()) * 15000 * 2 ** j.attempts),
    );
  }
  await query(
    `UPDATE mail_outbox SET status=$3,provider_id=$4,error=$5,next_attempt=$6,lease_until=null,updated=$7,
 payload=CASE WHEN $3='queued' THEN payload ELSE null END WHERE id=$1 AND attempts=$2 AND status='sending'`,
    [j.id, j.attempts, status, provider, error, next, Date.now()],
  );
  if (provider && status === 'accepted') await applyReceipt(provider);
  return status;
}
export async function applyReceipt(provider: string) {
  await query(
    `UPDATE mail_outbox SET status=CASE WHEN EXISTS(SELECT FROM mail_events WHERE provider_id=$1 AND kind='email.complained') THEN 'complained'
 WHEN EXISTS(SELECT FROM mail_events WHERE provider_id=$1 AND kind='email.bounced') THEN 'bounced' ELSE 'delivered' END,updated=$2
 WHERE provider_id=$1 AND EXISTS(SELECT FROM mail_events WHERE provider_id=$1)`,
    [provider, Date.now()],
  );
}
export async function dispatchMail() {
  const counts: Record<string, number> = {};
  if (mode() === 'disabled') return counts;
  const stop = Date.now() + 10000;
  for (let i = 0; i < 30 && Date.now() < stop; i++) {
    const job = await claim();
    if (!job) break;
    const result = await deliver(job);
    counts[result] = (counts[result] ?? 0) + 1;
  }
  return counts;
}
