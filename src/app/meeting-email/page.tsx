'use client';
import { useState, useEffect } from 'react';
import { request } from '@/lib/client';
import { meetingPath } from '@/lib/meeting-links';
type Review = { title: string; room: string; canReply: boolean; start: number };
function action(action: string, response?: string) {
  return request<Review>('/api/mail', { action, response, token: window.location.hash.slice(1) });
}
export default function EmailPage() {
  const [review, set] = useState<Review>(),
    [message, say] = useState('Loading meeting…');
  useEffect(() => {
    action('review')
      .then((r) => {
        set(r);
        say('');
      })
      .catch((e) => say(e.message));
  }, []);
  async function save(response?: string) {
    try {
      await action(response ? 'answer' : 'mute', response);
      say(response ? 'Response saved.' : 'Email reminders muted for this meeting.');
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <main className="stack" style={{ maxWidth: 460, margin: '8vh auto', padding: 24 }}>
      <h1>{review?.title || 'Playground Meet'}</h1>
      <p role="status">{message}</p>
      {review && (
        <>
          <p>
            {new Date(review.start).toLocaleString(undefined, {
              dateStyle: 'full',
              timeStyle: 'short',
            })}
          </p>
          {review.canReply &&
            ['accepted', 'tentative', 'declined'].map((r, i) => (
              <button className="button secondary" key={r} onClick={() => save(r)}>
                {['Accept', 'Maybe', 'Decline'][i]}
              </button>
            ))}
          <a className="button" href={meetingPath(review.room)}>
            View meeting
          </a>
          <button className="button secondary" onClick={() => save()}>
            Mute email reminders for this meeting
          </button>
        </>
      )}
    </main>
  );
}
