import { DB } from 'sqlite';

const defaultSettings = {
	parallelism: 5, // Reduced from 25 to help with memory usage
	idStackSize: 500,
	daysLookBack: 5,
	searchForNotFound: false,
	searchForFound: true,
	searchForNew: true,
	// Day of the week to run the scraper (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
	scheduleDayOfWeek: 1,
	// Time of day to run the scraper in HH:MM format
	scheduleTime: '02:00',
	// Interval in seconds to refresh logs and output files on the frontend
	refreshIntervalSeconds: 5,
	// Number of logs to display in the web interface
	maxLogsDisplayed: 20,
};

export type ConfigSettings = typeof defaultSettings;

// Separate auth settings - completely independent from config
export const getAuthSettings = () => ({
	basicAuth: Deno.env.get('BASICAUTH') === 'true',
	authUsername: Deno.env.get('BASICAUTH_USERNAME') || 'admin',
	authPassword: Deno.env.get('BASICAUTH_PASSWORD') || 'password',
});

export type AuthSettings = ReturnType<typeof getAuthSettings>;

/**
 * Gets the configuration from the database.
 * @param db The database connection.
 * @returns The configuration settings (excluding auth settings).
 */
export const getConfig = (db: DB): ConfigSettings => {
	const config: Partial<typeof defaultSettings> = {};
	const rows = db.query<[string, string]>('SELECT key, value FROM config');
	for (const [key, value] of rows) {
		if (key in defaultSettings) {
			const K = key as keyof typeof defaultSettings;
			const defaultValue = defaultSettings[K];
			if (typeof defaultValue === 'number') {
				config[K] = Number(value) as never;
			} else if (typeof defaultValue === 'boolean') {
				config[K] = (value === 'true') as never;
			} else {
				config[K] = value as never;
			}
		}
	}
	// Return only database config merged with default settings (no auth settings)
	return { ...defaultSettings, ...config };
};

/**
 * Inserts the default configuration into the database if it doesn't exist.
 * Auth settings are excluded as they're loaded from environment variables.
 * @param db The database connection.
 */
export const insertDefaultConfig = (db: DB) => {
	const existingKeys = new Set(
		db.query<[string]>('SELECT key FROM config').map((row) => row[0]),
	);
	db.query('BEGIN TRANSACTION');
	for (const [key, value] of Object.entries(defaultSettings)) {
		if (!existingKeys.has(key)) {
			db.query('INSERT INTO config (key, value) VALUES (?, ?)', [
				key,
				String(value),
			]);
		}
	}
	db.query('COMMIT');
};
