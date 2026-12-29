import Database from 'better-sqlite3';
import path from "node:path";

const db = new Database(path.join(import.meta.dirname, '..', '..', 'data', './app.db'));

async function initialize() {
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