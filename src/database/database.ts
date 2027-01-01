import path from "node:path";
import Database, {type Database as DatabaseType} from "better-sqlite3";
export {initialize as initializeLoggingDb} from './loggingDatabase.js';
export {initialize as initializeReactionDb} from './reactionDatabase.js'
export {initialize as initializeModerationDb} from './moderationDatabase.js';
const databasePath = process.env.Martin_DB ?? path.join(process.cwd(), 'data', 'Martin.db');
export const db: DatabaseType = new Database(databasePath, { fileMustExist: true });