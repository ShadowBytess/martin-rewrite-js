import { db } from "./database.js";

export const LogKinds = {
  Messages: "MessageLogChannelId",
  Users: "UserLogChannelId",
  Edits: "EditLogChannelId",
  Deletes: "DeleteLogChannelId",
  Usernames: "UsernameLogChannelId",
  Avatars: "AvatarLogChannelId",
  JoinLeave: "JoinLeaveLogChannelId",
} as const;

export type LogKind = keyof typeof LogKinds;

export type StoredMessage = Readonly<{
  MessageId: string;
  GuildId: string;
  ChannelId: string;
  AuthorId: string;
  AuthorName: string;
  Content: string;
  Attachments: string;
  CreatedAt: Date;
}>;

type RawStoredMessage = Omit<StoredMessage, "CreatedAt"> & { CreatedAt: string };

export type MemberSnapshot = Readonly<{
  Username: string;
  GlobalName: string | null;
  Nickname: string | null;
  AvatarId: string | null;
  GuildAvatarId: string | null;
}>;

export type UserChange = Readonly<{
  Id: bigint;
  GuildId: string;
  UserId: string;
  Kind: string;
  OldValue: string | null;
  NewValue: string | null;
  ChangedAt: Date;
}>;

export function initialize() {
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS LoggedMessages (
      MessageId TEXT PRIMARY KEY,
      GuildId TEXT NOT NULL,
      ChannelId TEXT NOT NULL,
      AuthorId TEXT NOT NULL,
      AuthorName TEXT NOT NULL,
      Content TEXT NOT NULL,
      Attachments TEXT NOT NULL,
      CreatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS IX_LoggedMessages_CreatedAt ON LoggedMessages (CreatedAt);

    CREATE TABLE IF NOT EXISTS MemberSnapshots (
      GuildId TEXT NOT NULL,
      UserId TEXT NOT NULL,
      Username TEXT NOT NULL,
      GlobalName TEXT NULL,
      Nickname TEXT NULL,
      AvatarId TEXT NULL,
      GuildAvatarId TEXT NULL,
      PRIMARY KEY (GuildId, UserId)
    );

    CREATE TABLE IF NOT EXISTS UserChanges (
      Id INTEGER PRIMARY KEY AUTOINCREMENT,
      GuildId TEXT NOT NULL,
      UserId TEXT NOT NULL,
      Kind TEXT NOT NULL,
      OldValue TEXT NULL,
      NewValue TEXT NULL,
      ChangedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS IX_UserChanges_GuildUser ON UserChanges (GuildId, UserId, Id DESC);

    CREATE TABLE IF NOT EXISTS LogSettings (
      GuildId TEXT PRIMARY KEY,
      MessageLogChannelId TEXT NULL,
      UserLogChannelId TEXT NULL
    );
  `);

  const rows = db.prepare<[], { name: string }>(`PRAGMA table_info(LogSettings);`).all();
  const existing = new Set(rows.map((row) => row.name.toLowerCase()));

  const extraColumns = [
    LogKinds.Edits,
    LogKinds.Deletes,
    LogKinds.Usernames,
    LogKinds.Avatars,
    LogKinds.JoinLeave,
  ];

  for (const col of extraColumns) {
    if (!existing.has(col.toLowerCase())) {
      db.prepare(`ALTER TABLE LogSettings ADD COLUMN ${col} TEXT NULL;`).run();
    }
  }
}

export function upsertMessage(message: StoredMessage) {
  db.prepare(`
    INSERT INTO LoggedMessages (MessageId, GuildId, ChannelId, AuthorId, AuthorName, Content, Attachments, CreatedAt)
    VALUES ($MessageId, $GuildId, $ChannelId, $AuthorId, $AuthorName, $Content, $Attachments, $CreatedAt)
    ON CONFLICT(MessageId) DO UPDATE SET
      Content = excluded.Content,
      Attachments = excluded.Attachments;
  `).run({
    ...message,
    CreatedAt: message.CreatedAt.toISOString(),
  });
}

export function getMessage(id: string): StoredMessage | undefined {
  const row = db
    .prepare(`SELECT * FROM LoggedMessages WHERE MessageId = ?;`)
    .get(id) as RawStoredMessage | undefined;

  if (!row) return undefined;
  return { ...row, CreatedAt: new Date(row.CreatedAt) };
}

export function getMessages(ids: string[]): StoredMessage[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(", ");
  const rows = db
    .prepare(`
      SELECT * FROM LoggedMessages
      WHERE MessageId IN (${placeholders})
      ORDER BY CAST(MessageId AS INTEGER);
    `)
    .all(...ids) as RawStoredMessage[];

  return rows.map((row) => ({ ...row, CreatedAt: new Date(row.CreatedAt) }));
}

export function deleteMessages(ids: string[]) {
  if (ids.length === 0) return;
  const stmt = db.prepare("DELETE FROM LoggedMessages WHERE MessageId = ?;");
  const runBatch = db.transaction((targetIds: string[]) => {
    for (const id of targetIds) stmt.run(id);
  });
  runBatch(ids);
}

export function purgeOldMessages(retentionMs: number): number {
  const cutoffIso = new Date(Date.now() - retentionMs).toISOString();
  const result = db
    .prepare("DELETE FROM LoggedMessages WHERE CreatedAt < $cutoff;")
    .run({ cutoff: cutoffIso });
  return result.changes;
}

// ---------------------------------------------------------------- member snapshots & history

function getSnapshot(guildId: string, userId: string): MemberSnapshot | null {
  const result = db.prepare(`
      SELECT Username, GlobalName, Nickname, AvatarId, GuildAvatarId
      FROM MemberSnapshots
      WHERE GuildId = $GuildId AND UserId = $UserId;
  `).get({ GuildId: guildId, UserId: userId });

  return (result as MemberSnapshot) ?? null;
}

function saveSnapshot(guildId: string, userId: string, snapshot: MemberSnapshot) {
  db.prepare(`
    INSERT INTO MemberSnapshots (GuildId, UserId, Username, GlobalName, Nickname, AvatarId, GuildAvatarId)
    VALUES ($GuildId, $UserId, $Username, $GlobalName, $Nickname, $AvatarId, $GuildAvatarId)
    ON CONFLICT(GuildId, UserId) DO UPDATE SET
    Username = excluded.Username,
    GlobalName = excluded.GlobalName,
    Nickname = excluded.Nickname,
    AvatarId = excluded.AvatarId,
    GuildAvatarId = excluded.GuildAvatarId;
  `).run({
    GuildId: guildId,
    UserId: userId,
    Username: snapshot.Username,
    GlobalName: snapshot.GlobalName ?? null,
    Nickname: snapshot.Nickname ?? null,
    AvatarId: snapshot.AvatarId ?? null,
    GuildAvatarId: snapshot.GuildAvatarId ?? null,
  });
}

/// <summary>Records members we have never seen before, without overwriting existing snapshots and without logging.</summary>
function seedSnapshots(guildId: string, members: [string, MemberSnapshot][]) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO MemberSnapshots (GuildId, UserId, Username, GlobalName, Nickname, AvatarId, GuildAvatarId)
    VALUES ($GuildId, $UserId, $Username, $GlobalName, $Nickname, $AvatarId, $GuildAvatarId);
  `);

  const insertMany = db.transaction((memberList: [string, MemberSnapshot][]) => {
    for (const [userId, snapshot] of memberList) {
      stmt.run({
        GuildId: guildId,
        UserId: userId,
        Username: snapshot.Username,
        GlobalName: snapshot.GlobalName ?? null,
        Nickname: snapshot.Nickname ?? null,
        AvatarId: snapshot.AvatarId ?? null,
        GuildAvatarId: snapshot.GuildAvatarId ?? null,
      });
    }
  });

  insertMany(members);
}

function addUserChanges(guildId: string, userId: string, changes: [string, string?, string?][]) {
  const stmt = db.prepare(`
    INSERT INTO UserChanges (GuildId, UserId, Kind, OldValue, NewValue, ChangedAt)
    VALUES ($guild, $user, $kind, $old, $new, $changed);
  `);

  const insertMany = db.transaction((changes: [string, string?, string?][]) => {
    for (const [kind, oldValue, newValue] of changes) {
      stmt.run({
        guild: guildId,
        user: userId,
        kind: kind,
        old: oldValue ?? null,
        new: newValue ?? null,
        changed: new Date().toISOString()
      });
    }
  });

  insertMany(changes);
}

function getUserChanges(guildId: string, userId: string, limit: number = 15): UserChange[] {
  const stmt = db.prepare(`
    SELECT Id, GuildId, UserId, Kind, OldValue, NewValue, ChangedAt
    FROM UserChanges 
    WHERE GuildId = $guild 
      AND UserId = $user
    ORDER BY Id 
      DESC LIMIT $limit;
  `).safeIntegers(true);
  let changes: UserChange[] = [];
  for (const row of stmt.all({guild: guildId, user: userId, limit: Math.min(Math.max(limit, 1), 25)}) as UserChange[]) {
    changes.push({...row, ChangedAt: new Date(row.ChangedAt)});
  }
  return changes;
}

// ---------------------------------------------------------------- log channels

export function getLogChannel(guildId: string, kind: LogKind): string | undefined {
  const column = LogKinds[kind];
  const val = db
    .prepare(`SELECT ${column} FROM LogSettings WHERE GuildId = $guild;`)
    .pluck()
    .get({ guild: guildId }) as string | null | undefined;

  return val ?? undefined;
}

export function getLogChannels(guildId: string): Map<LogKind, string> {
  const row = db
    .prepare(`SELECT * FROM LogSettings WHERE GuildId = $guild;`)
    .get({ guild: guildId }) as Record<string, string | null> | undefined;

  const result = new Map<LogKind, string>();
  if (!row) return result;

  for (const [kind, column] of Object.entries(LogKinds) as [LogKind, string][]) {
    const channelId = row[column];
    if (channelId) {
      result.set(kind, channelId);
    }
  }
  return result;
}

export function setLogChannel(guildId: string, kind: LogKind, channelId?: string) {
  const column = LogKinds[kind];
  db.prepare(`
    INSERT INTO LogSettings (GuildId, ${column})
    VALUES ($guild, $channel)
    ON CONFLICT(GuildId) DO UPDATE SET ${column} = excluded.${column};
  `).run({
    guild: guildId,
    channel: channelId ?? null,
  });
}