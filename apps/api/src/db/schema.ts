import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Everything the server keeps (ADR 0007, ADR 0015). There is no column for a
 * surname, a birthday, a school, an address of a device, or a time anything
 * took. Text from people is cleaned by the domain before it is written and
 * again after it is read.
 */

const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const families = pgTable('families', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** What the child loves, as the guardian last chose it. */
  interest: text('interest'),
  /** The lesson the guardian last opened or sent. */
  currentLesson: text('current_lesson'),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const guardians = pgTable('guardians', {
  id: uuid('id').primaryKey().defaultRandom(),
  familyId: uuid('family_id')
    .notNull()
    .references(() => families.id, { onDelete: 'cascade' }),
  /** The only thing known about a guardian. */
  email: text('email').notNull().unique(),
  createdAt: at('created_at').notNull().defaultNow(),
});

/** One live code per address. The code itself is never stored, only its keyed hash. */
export const signInCodes = pgTable('sign_in_codes', {
  email: text('email').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: at('expires_at').notNull(),
  triesLeft: integer('tries_left').notNull(),
});

/** When codes were sent to an address lately, to limit how often one can be asked for. Rows older than the limit's window are deleted. */
export const codeSends = pgTable(
  'code_sends',
  {
    email: text('email').notNull(),
    sentAt: at('sent_at').notNull(),
  },
  (table) => [index('code_sends_email').on(table.email)],
);

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  guardianId: uuid('guardian_id')
    .notNull()
    .references(() => guardians.id, { onDelete: 'cascade' }),
  expiresAt: at('expires_at').notNull(),
});

/** One child per family for now. `settings` is what `sanitizeChildSettings` reads. */
export const children = pgTable('children', {
  familyId: uuid('family_id')
    .primaryKey()
    .references(() => families.id, { onDelete: 'cascade' }),
  settings: jsonb('settings').notNull(),
});

/** A guardian's work on one lesson. `preparation` is what `readPreparation` reads. */
export const preparations = pgTable(
  'preparations',
  {
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').notNull(),
    preparation: jsonb('preparation').notNull(),
  },
  (table) => [primaryKey({ columns: [table.familyId, table.lessonId] })],
);

/** The lesson that was sent to the family's tablets: one sealed package, replaced by the next one sent. */
export const sentLessons = pgTable('sent_lessons', {
  familyId: uuid('family_id')
    .primaryKey()
    .references(() => families.id, { onDelete: 'cascade' }),
  package: jsonb('package').notNull(),
  sentAt: at('sent_at').notNull(),
});

/** A tablet waiting for a guardian to type its code. Short-lived; deleted when claimed and collected, or when its time is over. */
export const pairings = pgTable('pairings', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  /** Proves to the server that the asker is the tablet that started this pairing. */
  secretHash: text('secret_hash').notNull(),
  expiresAt: at('expires_at').notNull(),
  familyId: uuid('family_id').references(() => families.id, { onDelete: 'cascade' }),
});

/** When a guardian typed pairing codes lately, to limit guessing. */
export const pairingTries = pgTable(
  'pairing_tries',
  {
    guardianId: uuid('guardian_id')
      .notNull()
      .references(() => guardians.id, { onDelete: 'cascade' }),
    triedAt: at('tried_at').notNull(),
  },
  (table) => [index('pairing_tries_guardian').on(table.guardianId)],
);

/** A paired tablet: a token hash and the family it belongs to. Nothing about the tablet itself. */
export const devices = pgTable('devices', {
  id: uuid('id').primaryKey().defaultRandom(),
  familyId: uuid('family_id')
    .notNull()
    .references(() => families.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  /** The id of the package this tablet last collected, so the guardian can see that it arrived. */
  holds: text('holds'),
  pairedAt: at('paired_at').notNull().defaultNow(),
});

/**
 * When a family asked for a picture on the owner's key, to keep each family
 * within its allowance (ADR 0016). A time and nothing else: not what was
 * asked, not what came back. Rows older than the allowance's window are
 * deleted.
 */
export const generations = pgTable(
  'generations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    madeAt: at('made_at').notNull(),
  },
  (table) => [index('generations_family').on(table.familyId), index('generations_made_at').on(table.madeAt)],
);

/**
 * A family's own key for an AI provider, encrypted with a key the database
 * does not hold (ADR 0016). `ending` is its last four characters, which is
 * all that is ever shown of it again.
 */
export const aiKeys = pgTable('ai_keys', {
  familyId: uuid('family_id')
    .primaryKey()
    .references(() => families.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  sealed: text('sealed').notNull(),
  ending: text('ending').notNull(),
});

/**
 * A guardian's recorded voice (ADR 0017): which letter, syllable or word a
 * clip is of, and the fingerprint its sound file is kept under in the object
 * store. One clip for each thing said. No time and no device: when or where
 * it was recorded is not kept.
 */
export const voiceClips = pgTable(
  'voice_clips',
  {
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    /** `letter:π`, as the domain's `voiceItem` makes it. */
    key: text('key').notNull(),
    kind: text('kind').notNull(),
    text: text('text').notNull(),
    /** The SHA-256 of the sound file. */
    clip: text('clip').notNull(),
    type: text('type').notNull(),
    size: integer('size').notNull(),
  },
  (table) => [primaryKey({ columns: [table.familyId, table.key] })],
);
