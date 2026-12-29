import { eventInput, tz } from './calendar/model';
import { validReaction } from './reaction-library';
import { z } from 'zod';
import { maxBrowserUrl, parseBrowserUrl } from './browser-url';
import { maxSearchQuery, maxSearchResults } from './browser-search';
import { feedbackCharacterLimit } from './rating-feedback';
const browserPageUrl = z
  .string()
  .max(maxBrowserUrl)
  .transform((value, ctx) => {
    const url = parseBrowserUrl(value);
    if (url) return url.href;
    ctx.addIssue({ code: 'custom', message: 'Enter a public HTTPS page URL.' });
    return z.NEVER;
  });
export const displayName = z.string().trim().min(1).max(60);
export const username = z
  .string()
  .trim()
  .min(3, 'Use at least 3 characters.')
  .max(30, 'Use at most 30 characters.')
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/, 'Use letters, numbers, dots, underscores or hyphens.')
  .transform((value) => value.toLowerCase());
const credentialFields = {
  username: username.optional(),
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase())
    .optional(),
  name: displayName.optional(),
};
const oneIdentifier = (value: { username?: string; email?: string }) =>
  Boolean(value.username) !== Boolean(value.email);
export const loginCredentials = z
  .object({ ...credentialFields, password: z.string().min(1).max(128) })
  .refine(oneIdentifier, 'Enter a username or email.');
export const credentials = z
  .object({
    ...credentialFields,
    password: z.string().min(12, 'Use at least 12 characters for your password.').max(128),
  })
  .refine(oneIdentifier, 'Enter a username or email.');
export const roomInput = z.object({
  invites: eventInput.shape.invites,
  zone: tz.default('UTC'),
  title: z.string().trim().min(1).max(100),
  lobby: z.boolean().default(true),
  scheduledAt: z
    .number()
    .int()
    .max(8640000000000000)
    .refine((value) => value > Date.now(), 'Choose a future date and time.')
    .optional(),
});
export const safeUrl = z.union([
  z.literal(''),
  z
    .url()
    .max(2000)
    .refine((v) => new URL(v).protocol === 'https:', 'Use an HTTPS product URL'),
]);
const boardCoordinate = z.number().min(-1e9).max(1e9);
const boardPoint = z.tuple([boardCoordinate, boardCoordinate]);
function validBoardSpace(mark: { world?: boolean; points: number[][] }) {
  return mark.world || mark.points.every((point) => point.every((n) => n >= 0 && n <= 1));
}
export const chatRecipient = z.string().min(1).max(80).optional();
const chatLocation = z.union([
  z.object({
    label: z.string().trim().min(1).max(160),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  z.object({ label: z.string().trim().min(1).max(160) }).strict(),
]);
export const actionInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('transcript'),
    segment: z.uuid(),
    language: z.enum(['en', 'hi']).optional(),
    durationMs: z.number().int().positive().max(30000).optional(),
    spokenAt: z.number().int().nonnegative().optional(),
    text: z.string().trim().min(1).max(4000),
  }),
  z
    .object({
      type: z.literal('chat'),
      recipient: chatRecipient,
      text: z.string().trim().min(1).max(2000).optional(),
      sticker: z.string().max(96).refine(validReaction, 'Unknown sticker.').optional(),
      location: chatLocation.optional(),
    })
    .refine(
      (message) => [message.text, message.sticker, message.location].filter(Boolean).length === 1,
      'Choose one message, sticker, or location.',
    ),
  z.object({
    type: z.literal('reaction'),
    emoji: z.string().max(96).refine(validReaction, 'Unknown reaction.'),
  }),
  z.object({ type: z.literal('note-share'), text: z.string().max(20000) }),
  z.object({
    type: z.literal('note-edit'),
    id: z.uuid(),
    version: z.number().int().nonnegative(),
    text: z.string().max(20000),
  }),
  z.object({ type: z.literal('note-access'), id: z.uuid(), editable: z.boolean() }),
  z.object({ type: z.literal('note-stop'), id: z.uuid() }),
  z.object({ type: z.literal('hand'), raised: z.boolean() }),
  z.object({
    type: z.literal('notes'),
    text: z.string().max(20000),
    version: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('poll'),
    question: z.string().trim().min(1).max(200),
    options: z.array(z.string().trim().min(1).max(100)).min(2).max(6),
  }),
  z.object({
    type: z.literal('vote'),
    pollId: z.string().max(60),
    option: z.number().int().min(0).max(5),
  }),
  z.object({ type: z.literal('close-poll'), pollId: z.string().max(60) }),
  z
    .object({
      type: z.literal('stroke'),
      text: z
        .string()
        .trim()
        .min(1)
        .max(240)
        .refine(
          (value) =>
            value.split('\n').length <= 3 && value.split('\n').every((line) => line.length <= 80),
          'Use up to three lines of 80 characters.',
        )
        .optional(),
      fontSize: z.number().int().min(12).max(64).optional(),
      id: z.string().uuid(),
      wide: z.boolean().optional(),
      world: z.boolean().optional(),
      width: z.number().int().min(1).max(12).optional(),
      epoch: z.number().int().nonnegative().optional(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a six-digit hex color.'),
      points: z.array(boardPoint).min(2).max(500),
    })
    .refine(validBoardSpace, 'Invalid sheet coordinates'),
  z.object({ type: z.literal('clear-board') }),
  z.object({ type: z.literal('board-share'), active: z.boolean() }),
  z.object({ type: z.literal('board-undo'), id: z.uuid() }),
  z.object({
    type: z.literal('board-move'),
    id: z.uuid(),
    operation: z.uuid(),
    epoch: z.number().int().nonnegative(),
    dx: z.number().min(-1e6).max(1e6),
    dy: z.number().min(-1e6).max(1e6),
  }),
  z.object({
    type: z.literal('board-insert'),
    epoch: z.number().int().nonnegative(),
    groupId: z.uuid(),
    marks: z
      .array(
        z.object({
          id: z.uuid(),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          width: z.number().int().min(1).max(12),
          points: z.array(boardPoint).min(2).max(500),
          text: z.string().trim().min(1).max(80).optional(),
          fontSize: z.number().int().min(12).max(64).optional(),
        }),
      )
      .min(1)
      .max(20),
  }),
  z.object({
    type: z.literal('board-erase'),
    ids: z.array(z.uuid()).min(1).max(50),
    epoch: z.number().int().nonnegative(),
  }),
  z.object({ type: z.literal('board-restore'), epoch: z.number().int().nonnegative() }),
  z
    .object({
      type: z.literal('board-preview'),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
      world: z.boolean().optional(),
      id: z.uuid(),
      epoch: z.number().int().nonnegative(),
      width: z.number().int().min(1).max(12),
      points: z.array(boardPoint).min(1).max(50),
    })
    .refine(validBoardSpace, 'Invalid sheet coordinates'),
  z.object({
    type: z.literal('action-item'),
    id: z.uuid(),
    title: z.string().trim().min(1).max(240),
    ownerId: z.string().min(1).max(80),
    due: z.union([z.literal(''), z.iso.date()]),
  }),
  z.object({ type: z.literal('action-item-status'), id: z.uuid(), done: z.boolean() }),
  z.object({
    type: z.literal('decision'),
    id: z.uuid(),
    title: z.string().trim().min(1).max(240),
    reason: z.string().trim().max(1200),
  }),
  z.object({ type: z.literal('timer'), seconds: z.number().int().min(0).max(3600) }),
  z.object({ type: z.literal('timer-control'), operation: z.enum(['pause', 'resume']) }),
  z.object({ type: z.literal('bookmark'), id: z.uuid(), label: z.string().trim().min(1).max(160) }),
  z.object({ type: z.literal('remove-bookmark'), id: z.uuid() }),
  z.object({ type: z.literal('review'), url: safeUrl, task: z.string().max(2000) }),
  z.object({
    type: z.literal('browser-search'),
    query: z.string().trim().min(1).max(maxSearchQuery),
    results: z
      .array(
        z.object({
          url: z
            .string()
            .max(maxBrowserUrl)
            .refine((value) => !!parseBrowserUrl(value)),
          title: z.string().trim().min(1).max(240),
          snippet: z.string().max(320),
        }),
      )
      .min(1)
      .max(maxSearchResults),
  }),
  z.object({ type: z.literal('browser-stop-search'), shareId: z.uuid() }),
  z.object({
    type: z.literal('browser'),
    url: browserPageUrl.nullable(),
    title: z.string().trim().min(1).max(240).optional(),
  }),
  z.object({ type: z.literal('browser-remove-link'), url: browserPageUrl }),
  z.object({
    type: z.literal('browser-annotate'),
    shareId: z.uuid(),
    id: z.uuid(),
    points: z
      .array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]))
      .min(1)
      .max(160),
  }),
  z.object({ type: z.literal('browser-clear-annotations'), shareId: z.uuid() }),
  z.object({
    type: z.literal('marker'),
    kind: z.enum(['bug', 'idea', 'moment']),
    text: z.string().trim().min(1).max(2000),
  }),
  z.object({
    type: z.literal('rating'),
    rating: z.number().int().min(1).max(5),
    text: z.string().max(feedbackCharacterLimit),
  }),
  z.object({ type: z.literal('admit'), memberId: z.string().max(80) }),
  z.object({ type: z.literal('remove'), memberId: z.string().max(80) }),
  z.object({ type: z.literal('mute'), memberId: z.string().max(80) }),
  z.object({ type: z.literal('lock'), locked: z.boolean() }),
  z.object({ type: z.literal('lobby'), enabled: z.boolean() }),
  z.object({ type: z.literal('end') }),
]);
export type Action = z.infer<typeof actionInput>;
