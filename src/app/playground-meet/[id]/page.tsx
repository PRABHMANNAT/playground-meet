import type { Metadata } from 'next';
import { RoomEntry } from '@/components/room-entry';
import { publicOrigin } from '@/lib/app-url';
import { meetingInviteUrl } from '@/lib/meeting-links';
import { meetingPreview } from '@/lib/meeting-preview';
import { requireMeetingPage } from '@/lib/require-meeting-page';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const room = await requireMeetingPage(id);
  const { title, description } = meetingPreview(room);
  const url = meetingInviteUrl(id, publicOrigin());
  const image = {
    url: `${url}/preview.png?v=2-${room.version}-${Number(room.ended)}`,
    type: 'image/png',
    width: 1200,
    height: 630,
    alt: `${title} · ${description}`,
  };
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: 'website',
      siteName: 'Playground Meet',
      url,
      title,
      description,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  await requireMeetingPage(id);
  return <RoomEntry id={id} />;
}
