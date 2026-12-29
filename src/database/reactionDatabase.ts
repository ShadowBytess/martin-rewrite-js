import {db} from "./database.js";

export type ReactionRole = Readonly<{
  Id: string;
  GuildId: string;
  Roles: readonly string[];
  Emojis: readonly string[];
}>;

export function initialize() {
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS ReactionRoles (
      Id INTEGER PRIMARY KEY AUTOINCREMENT,
      GuildId TEXT NOT NULL,
      Roles ARRAY NOT NULL,
      Emojis ARRAY NOT NULL
    );
    CREATE INDEX IF NOT EXISTS IX_ReactionRoles_IdTarget
      ON ReactionRoles (Id);
    CREATE INDEX IF NOT EXISTS IX_ReactionRoles_GuildTarget
      ON ReactionRoles (GuildId);
  `);
}