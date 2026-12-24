import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const moment = (name: string) => timestamp(name, { withTimezone: true });

/** Members (id = Supabase Auth user id) and guests (random id plus a hashed token). */
export const people = pgTable(
  'people',
  {
    id: uuid().primaryKey(),
    role: text().notNull().default('member'),
    name: text().notNull(),
    nameKey: text('name_key').notNull(),
    points: integer().notNull().default(0),
    /** A rank granted for a period. Past this moment the person counts as a plain member everywhere. */
    roleExpiresAt: moment('role_expires_at'),
    title: text(),
    titleExpiresAt: moment('title_expires_at'),
    /** Honours shown beside the name. They carry no privileges. */
    awards: text().array().notNull().default([]),
    guestTokenHash: text('guest_token_hash').unique(),
    dmClosed: boolean('dm_closed').notNull().default(false),
    blockMedia: boolean('block_media').notNull().default(false),
    hideFriends: boolean('hide_friends').notNull().default(false),
    soundOn: boolean('sound_on').notNull().default(true),
    nameColor: text('name_color'),
    textColor: text('text_color'),
    country: text(),
    gender: text(),
    avatarMediaId: uuid('avatar_media_id'),
    bio: text().notNull().default(''),
    songMediaId: uuid('song_media_id'),
    songTitle: text('song_title').notNull().default(''),
    storyText: text('story_text').notNull().default(''),
    storyMediaId: uuid('story_media_id'),
    storyAt: moment('story_at'),
    roomId: text('room_id'),
    lastSeenAt: moment('last_seen_at').notNull().defaultNow(),
    noticesSeenAt: moment('notices_seen_at').notNull().defaultNow(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('people_points_not_negative', sql`${t.points} >= 0`),
    check('people_role_known', sql`${t.role} in ('guest', 'member', 'vip', 'moderator', 'admin', 'owner')`),
    check('people_gender_known', sql`${t.gender} in ('male', 'female')`),
    uniqueIndex('people_member_name').on(t.nameKey).where(sql`${t.role} <> 'guest'`),
    index('people_last_seen').on(t.lastSeenAt),
  ]
);

export const media = pgTable(
  'media',
  {
    id: uuid().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id').references(() => people.id, { onDelete: 'cascade' }),
    roomId: text('room_id'),
    purpose: text().notNull(),
    kind: text().notNull(),
    contentType: text('content_type').notNull(),
    size: integer().notNull(),
    chunks: integer().notNull(),
    /** Bit n is set once chunk n is stored. */
    uploaded: integer().notNull().default(0),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [index('media_owner').on(t.ownerId, t.createdAt)]
);

/** Room messages carry room_id; private messages carry recipient_id. */
export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey(),
    roomId: text('room_id'),
    senderId: uuid('sender_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id').references(() => people.id, { onDelete: 'cascade' }),
    kind: text().notNull().default('text'),
    body: text().notNull().default(''),
    mediaId: uuid('media_id').references(() => media.id, { onDelete: 'set null' }),
    createdAt: moment('created_at').notNull().defaultNow(),
    /** Moves on deletion too, so clients that already hold the message learn about it. */
    changedAt: moment('changed_at').notNull().defaultNow(),
    deletedAt: moment('deleted_at'),
  },
  (t) => [
    check('messages_one_destination', sql`(${t.roomId} is null) <> (${t.recipientId} is null)`),
    index('messages_room').on(t.roomId, t.changedAt),
    index('messages_private').on(t.senderId, t.recipientId, t.changedAt),
    index('messages_sender').on(t.senderId, t.createdAt),
  ]
);

/** One row per side of a private conversation. */
export const threads = pgTable(
  'threads',
  {
    ownerId: uuid('owner_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    peerId: uuid('peer_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    unread: integer().notNull().default(0),
    preview: text().notNull().default(''),
    closed: boolean().notNull().default(false),
    /** 'request' until the owner of this row answers someone new; 'declined' refuses them from then on. */
    state: text().notNull().default('open'),
    lastAt: moment('last_at').notNull().defaultNow(),
    clearedAt: moment('cleared_at'),
  },
  (t) => [
    primaryKey({ columns: [t.ownerId, t.peerId] }),
    check('threads_state_known', sql`${t.state} in ('open', 'request', 'declined')`),
  ]
);

export const ignores = pgTable(
  'ignores',
  {
    ownerId: uuid('owner_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    targetId: uuid('target_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.targetId] })]
);

export const friendships = pgTable(
  'friendships',
  {
    requesterId: uuid('requester_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    addresseeId: uuid('addressee_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    accepted: boolean().notNull().default(false),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.requesterId, t.addresseeId] }),
    uniqueIndex('friendships_pair').on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`
    ),
    index('friendships_addressee').on(t.addresseeId),
  ]
);

/** Abuse reports keep their own copy of the messages, so deleting a conversation does not erase the evidence. */
export const reports = pgTable(
  'reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    targetId: uuid('target_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    source: text().notNull(),
    roomId: text('room_id'),
    reason: text().notNull().default(''),
    messages: jsonb().notNull(),
    /** Files kept until the report is closed. */
    mediaIds: uuid('media_ids').array().notNull().default([]),
    createdAt: moment('created_at').notNull().defaultNow(),
    resolvedAt: moment('resolved_at'),
    resolvedBy: uuid('resolved_by').references(() => people.id, { onDelete: 'set null' }),
  },
  (t) => [
    // One open report per reporter, person and place.
    uniqueIndex('reports_open').on(t.reporterId, t.targetId, t.source).where(sql`${t.resolvedAt} is null`),
    index('reports_created').on(t.createdAt),
  ]
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    active: boolean().notNull().default(true),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [index('announcements_created').on(t.createdAt)]
);

/** Who runs a room, and until when. One tenant per room; an entry past its end has no effect. */
export const roomRentals = pgTable(
  'room_rentals',
  {
    roomId: text('room_id').primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    dailyPoints: integer('daily_points').notNull(),
    /** Points handed out on grantedDay. Counted here so the daily limit is checked and spent in one step. */
    grantedPoints: integer('granted_points').notNull().default(0),
    grantedDay: text('granted_day').notNull().default(''),
    endsAt: moment('ends_at').notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [index('room_rentals_tenant').on(t.tenantId)]
);

/** People kept out of a room (kick) or silenced in it (mute) until a moment. */
export const roomSanctions = pgTable(
  'room_sanctions',
  {
    roomId: text('room_id').notNull(),
    personId: uuid('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    until: moment('until').notNull(),
    byId: uuid('by_id').references(() => people.id, { onDelete: 'set null' }),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.personId, t.kind] }),
    check('room_sanctions_kind_known', sql`${t.kind} in ('kick', 'mute')`),
  ]
);

export const roomPins = pgTable('room_pins', {
  roomId: text('room_id').primaryKey(),
  messageId: uuid('message_id').notNull().references(() => messages.id, { onDelete: 'cascade' }),
  pinnedBy: uuid('pinned_by').references(() => people.id, { onDelete: 'set null' }),
  createdAt: moment('created_at').notNull().defaultNow(),
});

/** The record of every change to points, ranks and rentals. Rows are only ever added. */
export const operations = pgTable(
  'operations',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text().notNull(),
    actorId: uuid('actor_id').references(() => people.id, { onDelete: 'set null' }),
    targetId: uuid('target_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    roomId: text('room_id'),
    delta: integer().notNull().default(0),
    /** The balance after the change. */
    balance: integer(),
    role: text(),
    title: text(),
    award: text(),
    until: moment('until'),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('operations_created').on(t.createdAt),
    index('operations_target').on(t.targetId, t.createdAt),
    index('operations_actor').on(t.actorId, t.createdAt),
  ]
);

/** Words and links hidden from what people write. */
export const bannedTerms = pgTable('banned_terms', {
  /** The folded form, so spelling variants of one word are stored once. */
  key: text().primaryKey(),
  term: text().notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
});

/** Calls by name, accepted friendships and the owner's replies. Changes to points and ranks are read from operations. */
export const notices = pgTable(
  'notices',
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    actorId: uuid('actor_id').references(() => people.id, { onDelete: 'cascade' }),
    roomId: text('room_id'),
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'cascade' }),
    body: text().notNull().default(''),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('notices_kind_known', sql`${t.kind} in ('mention', 'friend', 'reply')`),
    index('notices_person').on(t.personId, t.createdAt),
    index('notices_message').on(t.messageId),
  ]
);

/** The colour and background picture of a room. */
export const roomLooks = pgTable('room_looks', {
  roomId: text('room_id').primaryKey(),
  color: text(),
  imageId: uuid('image_id').references(() => media.id, { onDelete: 'set null' }),
  changedBy: uuid('changed_by').references(() => people.id, { onDelete: 'set null' }),
  changedAt: moment('changed_at').notNull().defaultNow(),
});

/** Choices the owner makes for the whole chat: 'entry' (a look) and 'radio' (a list of stations). */
export const appSettings = pgTable('app_settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  changedAt: moment('changed_at').notNull().defaultNow(),
});

/** What people write to the owner. */
export const contactMessages = pgTable(
  'contact_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
    closedAt: moment('closed_at'),
  },
  (t) => [index('contact_messages_created').on(t.createdAt)]
);
