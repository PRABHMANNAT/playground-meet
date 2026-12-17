import { Webhook } from 'svix';
import { z } from 'zod';
import { readBody } from '@/lib/read-body';
import { transaction } from '@/lib/db';
import { digest } from '@/lib/ids';
import { applyReceipt } from '@/lib/calendar/mail/worker';
import { mode } from '@/lib/calendar/mail/config';
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret || mode() !== 'live') return new Response(null, { status: 403 });
  const id = req.headers.get('svix-id') || '';
  let event;
  try {
    const raw = await readBody(req);
    if (!id) throw new Error();
    new Webhook(secret).verify(raw, Object.fromEntries(req.headers));
    event = z
      .object({
        type: z.string(),
        data: z.object({ email_id: z.string(), to: z.array(z.string()) }),
      })
      .parse(JSON.parse(raw));
  } catch {
    return new Response(null, { status: 401 });
  }
  const { type, data } = event;
  if (['email.delivered', 'email.bounced', 'email.complained'].includes(type)) {
    await transaction(async (db) => {
      const saved = await db.query(
        'INSERT INTO mail_events VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
        [id, data.email_id, type, Date.now()],
      );
      if (saved.rows.length && type !== 'email.delivered')
        for (const email of data.to)
          await db.query('INSERT INTO mail_suppressed VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
            digest(email.trim().toLowerCase()),
            type,
            Date.now(),
          ]);
    });
    await applyReceipt(data.email_id);
  }
  return new Response(null, { status: 204 });
}
