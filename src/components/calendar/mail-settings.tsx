'use client';
import { useEffect, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { request } from '@/lib/client';
import type { Person } from '@/lib/types';

export function MailSettings({
  onGuest,
  invite = false,
}: {
  onGuest?: (person: Person) => void;
  invite?: boolean;
}) {
  const [state, set] = useState<{ available: boolean; verified: boolean } | null>();
  const [email, address] = useState(''),
    [code, enter] = useState(''),
    [sent, sending] = useState(false),
    [busy, wait] = useState(false),
    [error, say] = useState('');
  useEffect(() => {
    request<{ available: boolean; verified: boolean }>('/api/mail')
      .then(set)
      .catch(() => set(null));
  }, []);
  async function verify(form: HTMLFormElement | null) {
    wait(true);
    say('');
    try {
      if (onGuest && form) {
        const { person } = await request<{ person: Person }>('/api/session', {
          name: new FormData(form).get('name'),
        });
        onGuest(person);
      }
      await request('/api/mail', {
        action: sent ? 'verify' : 'send',
        email: email.trim(),
        code,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (sent) set({ available: true, verified: true });
      else sending(true);
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {invite && (
        <label>
          Invite by email or @username
          <span className="launch-field-control">
            <UsersRound size={18} aria-hidden="true" />
            <input
              name="invites"
              placeholder="Separate with commas"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={5000}
            />
          </span>
        </label>
      )}
      {state === null ? (
        <small role="alert">Couldn’t check email delivery. Reload to check again.</small>
      ) : state && !state.available ? (
        <small>Email delivery is off. Share the meeting link with your guests directly.</small>
      ) : state?.verified ? (
        <small>
          Email verified. Members without a verified address can enable email in Reminder
          preferences.
        </small>
      ) : (
        state && (
          <>
            <small>
              {invite
                ? 'Verify your email before sending invitations. Leave guests blank to share a link.'
                : 'Verify your notification email to send and receive invitations.'}
            </small>
            <label>
              Your notification email
              <input
                name="notificationEmail"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  address(e.target.value);
                  sending(false);
                  enter('');
                }}
              />
            </label>
            {sent && (
              <label>
                Six-digit code (valid for 10 minutes)
                <input
                  name="notificationCode"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => enter(e.target.value)}
                />
              </label>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={busy || !email}
              onClick={(e) => verify(e.currentTarget.form)}
            >
              {sent ? 'Verify email' : 'Send verification code'}
            </button>
            {sent && (
              <button type="button" onClick={() => sending(false)}>
                Request another code
              </button>
            )}
            {error && <small role="alert">{error}</small>}
          </>
        )
      )}
    </>
  );
}
