import pLimit from 'p-limit';

import { createTasks } from './modules/old/get-products-list.ts';

import { RequestMonitor } from './modules/request-monitoring.ts';
import { processTasks } from './modules/request-processing.ts';
import { createCsvReportFromLogs } from './modules/create-report.ts';
import { getConfig, insertDefaultConfig } from './config/config.ts';
import { createOrOpenFile } from './modules/modules.ts';
import { Database } from 'bun:sqlite';
import { log } from './modules/web-logger.ts';
import type { BunFile } from 'bun';
import db, { initializeDb, testDbConnection } from './db/connection.ts';

/**
 * The main function of the application.
 * It orchestrates the process of fetching product prices.
 * @param db The database connection to use.
 * @param bufferFile The file to use for buffering queries.
 */
export const main = async (
) => {
	const config = await getConfig();
	await insertDefaultConfig(config);
	initializeDb(config)
	await testDbConnection()


	// log(db, 'First executing queries from the buffer file');	// await executeBufferQueries(db);

	// const taskList = await createTasks(config, db);
	// const bufferPath = '.buffer'; // Constant buffer file path
	// const bf = bufferFile ?? await createOrOpenFile(db, bufferPath);

	// if (taskList.size == 0) {
	// 	log(
	// 		db,
	// 		'Product price research is finished!, Creating output CSV...',
	// 	);

	// 	await createCsvReportFromLogs(db);
	// 	return;
	// }

	// const monitor = new RequestMonitor(db);
	// monitor.setTotalTasks(taskList.size);
	// const limit = pLimit(config.parallelism);

	// await Promise.all(
	// 	Array.from(taskList).map((task) => {
	// 		return limit(() => processTasks(db, task, monitor, bf));
	// 	}),
	// );

	// monitor.stop();
	// main(db, bf);
};

main()