import { api } from '@/lib/http';
import { requirePerson } from '@/lib/session';
import { authorize } from '@/lib/authorization';
import { query } from '@/lib/db';

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  api(async () => {
    const { id } = await params;
    const room = await authorize(id, await requirePerson(), false, true);
    const rows = await query<{
      id: number | string;
      created: string | number;
      name: string;
      text: string;
      language: string | null;
      duration: string | null;
    }>(
      "SELECT id, created, name, payload->>'text' AS text,payload->>'language' AS language,payload->>'durationMs' AS duration FROM events WHERE room=$1 AND kind='transcript' ORDER BY created, id",
      [id],
    );
    return {
      title: room.title,
      started: room.state.lifecycle?.startedAt ?? room.created,
      lines: rows.map((row) => ({
        id: Number(row.id),
        at: Number(row.created),
        speaker: row.name,
        text: row.text,
        language: row.language === 'hi' ? 'hi' : 'en',
        durationMs: row.duration ? Number(row.duration) : undefined,
      })),
    };
  });
