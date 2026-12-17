import { store, transaction } from '../src/lib/db';
import { mode } from '../src/lib/calendar/mail/config';
import { plan } from '../src/lib/calendar/mail/planner';
async function run() {
  if (mode() === 'disabled') throw Error('Configure the target mail environment first.');
  const apply = process.argv.includes('--apply'),
    rollback = new Error('dry run');
  let count = 0;
  try {
    await transaction(async (db) => {
      const rooms = await db.query<{ id: string }>(
        'SELECT id FROM rooms WHERE NOT ended AND scheduled_at>$1 ORDER BY id FOR UPDATE',
        [Date.now()],
      );
      for (const { id } of rooms.rows) count += await plan(db, { room: id }, { backfill: true });
      if (!apply) throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  console.log(apply ? 'Queued' : 'Dry run', count, 'future email reminders.');
}
run()
  .catch(() => {
    console.error('Backfill failed. Check database and email configuration.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await (await store()).close();
  });
