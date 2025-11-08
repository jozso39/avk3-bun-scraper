import { DB } from 'sqlite';
import { writeLog as writeLogToDb } from '../db/connection.ts';

/**
 * Logs a message to the console and saves it to the database.
 * @param db The database connection.
 * @param message The message to log.
 * @param args Additional arguments to log.
 */
export function log(db: DB, message: string, ...args: unknown[]) {
	console.log(message, ...args);
	writeLogToDb(db, message);
}
