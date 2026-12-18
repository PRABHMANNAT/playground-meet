import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { requireMeetingPage } from '@/lib/require-meeting-page';
import { meetingPreview } from '@/lib/meeting-preview';

function Clock({ time }: { time: string }) {
  const [hour, minute] = time.split(' ')[0].split(':').map(Number);
  const point = (angle: number, radius: number) => ({
    x: 220 + radius * Math.sin((angle * Math.PI) / 180),
    y: 220 - radius * Math.cos((angle * Math.PI) / 180),
  });
  const h = point(hour * 30 + minute / 2, 106);
  const m = point(minute * 6, 160);
  return (
    <svg width="296" height="296" viewBox="0 0 440 440">
      <circle cx="220" cy="220" r="217" fill="#191919" stroke="#353535" strokeWidth="2" />
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const a = point(6 * i, major ? 167 : 181),
          b = point(6 * i, 192);
        return (
          <line
            key={i}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={major ? '#eeeeea' : '#616161'}
            strokeWidth={major ? 6 : 3}
          />
        );
      })}
      <path
        d={`M ${h.x} ${h.y} L 220 220 L ${m.x} ${m.y}`}
        stroke="#fafafa"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="15"
        fill="none"
      />
      <circle cx="220" cy="220" r="14" fill="#fafafa" />
      <circle cx="220" cy="220" r="6" fill="#151515" />
    </svg>
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { title, description, schedule } = meetingPreview(await requireMeetingPage(id));
  const [font, icon] = await Promise.all([
    readFile(join(process.cwd(), 'public/brand/manrope-700.ttf')),
    readFile(join(process.cwd(), 'public/brand/icon.png')),
  ]);
  // Keep the full Unicode title in the metadata. Render only locally available glyphs
  // on the card so the renderer never requests user text from a remote font service.
  const localTitle = title
    .normalize('NFC')
    .replace(/[^ -~À-ÿ–—‘’“”…·]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const headline = localTitle || 'Video meeting';
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: '#0b0b0b',
        color: '#fafafa',
        fontFamily: 'Manrope',
        // WhatsApp Web crops the outer edges of the 1200 × 630 thumbnail.
        padding: '106px 176px',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 36, letterSpacing: -1.6 }}>
        <img
          src={`data:image/png;base64,${icon.toString('base64')}`}
          width={46}
          height={46}
          style={{ marginRight: 12 }}
          alt=""
        />
        playground.
        <span
          style={{
            marginLeft: 16,
            padding: '4px 18px 6px',
            borderRadius: 30,
            color: '#111',
            background: '#fafafa',
            fontSize: 22,
            letterSpacing: -1,
          }}
        >
          meet
        </span>
      </div>
      {schedule && (
        <div style={{ display: 'flex', position: 'absolute', top: 167, right: 176 }}>
          <Clock time={schedule.time} />
        </div>
      )}
      <div
        style={{
          display: 'block',
          width: schedule ? 522 : 848,
          fontSize: headline.length > 26 ? 54 : 70,
          lineHeight: 1.12,
          letterSpacing: -2,
          lineClamp: 2,
          wordBreak: 'break-word',
          overflow: 'hidden',
        }}
      >
        {headline}
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          letterSpacing: -1,
          fontSize: 32,
          color: '#c9c9c9',
        }}
      >
        {schedule ? (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ color: '#fafafa', fontSize: 36, marginBottom: 6 }}>{schedule.time}</span>
            <span>
              {schedule.date} · {schedule.duration}
            </span>
          </div>
        ) : (
          description
        )}
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [{ name: 'Manrope', data: font, weight: 700 }],
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Robots-Tag': 'noindex' },
    },
  );
}
