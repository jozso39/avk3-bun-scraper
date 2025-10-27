import { SQL } from "bun";

const defaultSettings = {
	parallelism: 5, // Reduced from 25 to help with memory usage
	idStackSize: 500,
	daysLookBack: 5,
	searchForNotFound: false,
	searchForFound: true,
	searchForNew: true,
	refreshIntervalSeconds: 5,
	maxLogsDisplayed: 20,
};

export type ConfigSettings = typeof defaultSettings;

/**
 * Gets the configuration from the database. Use only once
 * @returns The configuration settings (excluding auth settings).
 */
export const getConfig = async (): Promise<ConfigSettings> => {
	const configPg = new SQL(Bun.env.DATABASE_URL!)
	const configDbCall = await configPg`SELECT * from config`.catch((err) => {
		throw new Error(`Error getting config:\n${err}`)
	})

	const config = Object.fromEntries(
		configDbCall.map((v: { key: string, value: string }) => [v.key, parseInt(v.value) || v.value])
	)

	await configPg.close()
	return config as ConfigSettings
};

/**
 * Inserts the default configuration into the database if it doesn't exist. Should be used only after migration
 */
export const insertDefaultConfig = async (config: ConfigSettings) => {
	const existingKeys = Object.keys(config)
	const toBeAdded: { key: string, value: string | boolean | number }[] = []
	// get which keys are not in the database
	for (const defaultKey of Object.keys(defaultSettings)) {
		if (!existingKeys.includes(defaultKey)) {
			toBeAdded.push({ key: defaultKey, value: defaultSettings[defaultKey as keyof ConfigSettings] })
		}
	}
	// import the keys
	if (toBeAdded.length) {
		console.log(`These configs will be saved to DB: ${toBeAdded.map(o => o.key).join(", ")}`)
		// create connection
		const configPg = new SQL(Bun.env.DATABASE_URL!)

		for (const o of toBeAdded) {
			const [_configItem] = await configPg`
			INSERT INTO config(key,value)
			VALUES (${o.key}, ${o.value})
			RETURNING *`.catch((err) => {
				throw new Error(`Inserting default config failed:\n${err}`)
			})
		}
		return configPg.close()
	}
	return console.log(`config: no configs need to be imported`)
};
