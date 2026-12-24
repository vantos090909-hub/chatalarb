import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const moment = (name: string) => timestamp(name, { withTimezone: true });

/** Account numbers people see and share. The owner's own number is below the start, so nobody else can get it. */
export const accountNumbers = pgSequence('account_numbers', { startWith: 130000001 });

/** Members (id = Supabase Auth user id) and guests (random id plus a hashed token). */
export const people = pgTable(
  'people',
  {
    id: uuid().primaryKey(),
    accountNo: integer('account_no').notNull().unique().default(sql`nextval('account_numbers')`),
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
    birthYear: integer('birth_year'),
    relation: text(),
    avatarMediaId: uuid('avatar_media_id'),
    bio: text().notNull().default(''),
    songMediaId: uuid('song_media_id'),
    songTitle: text('song_title').notNull().default(''),
    storyText: text('story_text').notNull().default(''),
    storyMediaId: uuid('story_media_id'),
    storyAt: moment('story_at'),
    /** Changes with each new story, so comments stay with the one they were written under. */
    storyId: uuid('story_id').notNull().defaultRandom(),
    /** A frame around the picture, given by an owner until it is taken back. */
    frame: text(),
    roomId: text('room_id'),
    lastSeenAt: moment('last_seen_at').notNull().defaultNow(),
    noticesSeenAt: moment('notices_seen_at').notNull().defaultNow(),
    /** The same for accepted friendships and talks, and for public notices: each has its own badge. */
    friendsSeenAt: moment('friends_seen_at').notNull().defaultNow(),
    newsSeenAt: moment('news_seen_at').notNull().defaultNow(),
    /** Where the last request came from, so the owner can ban the address. IPv6 is kept as its /64 network. */
    lastIp: text('last_ip'),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('people_points_not_negative', sql`${t.points} >= 0`),
    check('people_role_known', sql`${t.role} in ('guest', 'member', 'vip', 'moderator', 'admin', 'advisor', 'coowner', 'owner')`),
    check('people_gender_known', sql`${t.gender} in ('male', 'female')`),
    check('people_relation_known', sql`${t.relation} in ('single', 'engaged', 'married', 'divorced', 'widowed')`),
    uniqueIndex('people_member_name').on(t.nameKey).where(sql`${t.role} <> 'guest'`),
    index('people_last_seen').on(t.lastSeenAt),
    index('people_last_ip').on(t.lastIp),
  ]
);

/** Every chat room. A deleted room keeps its row so the records can still name it. */
export const rooms = pgTable(
  'rooms',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    category: text().notNull(),
    hint: text().notNull().default(''),
    /** Other spellings people search for. */
    aliases: text().notNull().default(''),
    /** The country whose flag marks the room. */
    flag: text(),
    vipOnly: boolean('vip_only').notNull().default(false),
    /** Whether the tenant may change the room's name, colour, background and password, as far as the matrix lets them. */
    tenantStyles: boolean('tenant_styles').notNull().default(true),
    /** Salt and scrypt hash. People who know the password get a row in room_keys. */
    passwordHash: text('password_hash'),
    /** A locked room can be read, and written in only by the people who run it. */
    locked: boolean().notNull().default(false),
    /** Everything said before this moment was deleted. */
    clearedAt: moment('cleared_at'),
    position: integer().notNull().default(1000),
    createdAt: moment('created_at').notNull().defaultNow(),
    deletedAt: moment('deleted_at'),
  },
  (t) => [check('rooms_category_known', sql`${t.category} in ('public', 'arab', 'world')`)]
);

/** Who opened a room with its password, and how often someone got it wrong. Emptied when the password changes. */
export const roomKeys = pgTable(
  'room_keys',
  {
    roomId: text('room_id').notNull(),
    personId: uuid('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    opened: boolean().notNull().default(false),
    tries: integer().notNull().default(0),
    triedAt: moment('tried_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.personId] })]
);

/** People taking part in a room's live voice, one place each. Someone unheard of for a while has left. */
export const voiceSeats = pgTable(
  'voice_seats',
  {
    personId: uuid('person_id').primaryKey().references(() => people.id, { onDelete: 'cascade' }),
    roomId: text('room_id').notNull(),
    /** One browser tab. The sound itself goes from browser to browser. */
    session: uuid().notNull().unique(),
    speaking: boolean().notNull().default(false),
    seenAt: moment('seen_at').notNull().defaultNow(),
  },
  (t) => [index('voice_seats_room').on(t.roomId, t.seenAt)]
);

/** What two browsers tell each other to connect. Deleted once delivered. */
export const voiceSignals = pgTable(
  'voice_signals',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity({ cycle: true }),
    fromSession: uuid('from_session').notNull(),
    toSession: uuid('to_session').notNull(),
    data: jsonb().notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [index('voice_signals_to').on(t.toSession, t.id)]
);

/**
 * Addresses and accounts kept out of the whole chat. A row with an address bans that address, and the person in it
 * only says whose it was; a row without one bans the account. A lifted ban stays as a record.
 */
export const bans = pgTable(
  'bans',
  {
    id: uuid().primaryKey().defaultRandom(),
    ip: text(),
    personId: uuid('person_id').references(() => people.id, { onDelete: 'set null' }),
    name: text().notNull().default(''),
    reason: text().notNull().default(''),
    /** null is for good. */
    until: moment('until'),
    byId: uuid('by_id').references(() => people.id, { onDelete: 'set null' }),
    createdAt: moment('created_at').notNull().defaultNow(),
    liftedAt: moment('lifted_at'),
  },
  (t) => [index('bans_ip').on(t.ip), index('bans_person').on(t.personId)]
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
    /** A private file its receiver may open one time; opening deletes it. */
    viewOnce: boolean('view_once').notNull().default(false),
    openedAt: moment('opened_at'),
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
    /** When the owner of this row last had the conversation on screen; the other side's messages up to then are read. */
    readAt: moment('read_at'),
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
    /** Set when a tenant wrote it for the people of one room. */
    roomId: text('room_id'),
    /** Who it is for when it is not for one room. */
    audience: text().notNull().default('all'),
    body: text().notNull(),
    active: boolean().notNull().default(true),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('announcements_audience_known', sql`${t.audience} in ('all', 'guests', 'members', 'tenants')`),
    index('announcements_created').on(t.createdAt),
  ]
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

/** People kept out of a room (kick) or silenced in it (mute) until a moment. The room '*' stands for all of them. */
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

/**
 * The record of everything done with authority: points, ranks, rentals, names, rooms, bans, kicks, mutes, deleted
 * messages, public notices, settings, and what Superbot stopped. Rows are only ever added.
 * What the owner does to a room, an address or a private chat has no target, so it reaches nobody as a notice.
 */
export const operations = pgTable(
  'operations',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text().notNull(),
    actorId: uuid('actor_id').references(() => people.id, { onDelete: 'set null' }),
    /** Empties when a guest is cleaned up; the note keeps their name. */
    targetId: uuid('target_id').references(() => people.id, { onDelete: 'set null' }),
    roomId: text('room_id'),
    delta: integer().notNull().default(0),
    /** The balance after the change. */
    balance: integer(),
    role: text(),
    title: text(),
    award: text(),
    until: moment('until'),
    /** Names as they were: a room, an address, the old and new name. */
    note: text().notNull().default(''),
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

/** What friends write under a story. Deleted with the story. */
export const storyComments = pgTable(
  'story_comments',
  {
    id: uuid().primaryKey(),
    storyId: uuid('story_id').notNull(),
    /** Whose story it is. */
    ownerId: uuid('owner_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('story_comments_story').on(t.storyId, t.createdAt),
    index('story_comments_owner').on(t.ownerId),
    index('story_comments_author').on(t.authorId, t.createdAt),
  ]
);

/** Calls by name, accepted friendships and talks, comments on a story, and the owner's replies. Changes to points and ranks are read from operations. */
export const notices = pgTable(
  'notices',
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    actorId: uuid('actor_id').references(() => people.id, { onDelete: 'cascade' }),
    roomId: text('room_id'),
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'cascade' }),
    commentId: uuid('comment_id').references(() => storyComments.id, { onDelete: 'cascade' }),
    body: text().notNull().default(''),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('notices_kind_known', sql`${t.kind} in ('mention', 'friend', 'talk', 'reply', 'comment')`),
    index('notices_person').on(t.personId, t.createdAt),
    index('notices_message').on(t.messageId),
    index('notices_comment').on(t.commentId),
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

/** Choices the owner makes for the whole chat: 'entry' (a look), 'radio' (a list of stations), 'tones' (a sound for each event) and 'policy' (the permission matrix). 'owner' remembers which address the owner's account was matched by. */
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
