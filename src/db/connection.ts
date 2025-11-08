import { SQL } from 'bun';

import { log } from '../modules/web-logger.ts';
import type { ConfigSettings } from '../config/config.ts';

type DbWriteProductDetail = {
	type: 'product-detail';
	code: string;
	id: string;
	name: string;
};

type DbWriteProductPrice = {
	type: 'product-price';
	code: string;
	id: string;
	price: string;
};
export type DbWriteProductNotFound = {
	type: 'product-not-found';
	code: string;
};
export type DbWriteRemoveProductId = {
	type: 'remove-product-id';
	code: string;
};

export type DbWriteRequestError = {
	type: 'request-error';
	code?: string;
	message: string;
	detail: string;
};

export type DbWriteQueue =
	| DbWriteProductDetail
	| DbWriteProductPrice
	| DbWriteRequestError
	| DbWriteProductNotFound
	| DbWriteRemoveProductId;

let db: null | SQL = null


export const initializeDb = (config: ConfigSettings): SQL => {
	if (!db) {
		db = new SQL({
			url: Bun.env.DATABASE_URL!,
			max: config.parallelism,
			onclose: client => {
				console.log('PostgreSQL connection closed');
			},
		})
	}
	return db
}

export const testDbConnection = async () => {
	if (!db) throw new Error(`DB test failed, db not initialized.`)
	return await db`SELECT 1`.catch((err) => {
		throw new Error(`DB test failed.\n${err}`)
	})
}


// export const createQuery = (
// 	data: DbWriteQueue,
// ) => {
// 	const now = new Date().toISOString();
// 	switch (data.type) {
// 		// not setting last_checked to null so that it would find the products price afterwards
// 		case 'product-detail':
// 			return `UPDATE products SET name = '${data.name}', product_id = '${data.id}', last_checked = NULL, found = NULL WHERE code = '${data.code}'`;
// 		case 'product-price':
// 			return `UPDATE products SET price = ${data.price}, last_checked = '${now}', found = 1 WHERE code = '${data.code}'`;
// 		case 'product-not-found':
// 			return `UPDATE products SET last_checked = '${now}', found = 0 WHERE code = '${data.code}'`;
// 		case 'request-error':
// 			return `INSERT INTO errors (time, message, details, code) VALUES ('${now}', '${data.message}', '${data.detail}', '${data.code}');`;
// 		case 'remove-product-id':
// 			return `UPDATE products SET last_checked = '${now}', found = 0, product_id = NULL WHERE code = '${data.code}'`;
// 		default:
// 			throw new Error('Unknown data type');
// 	}
// };

// export const deleteOldErrors = (daysLimit: number, db: DB) => {
// 	try {
// 		db.query(`DELETE FROM errors 
// WHERE time < datetime('now', '-${daysLimit} days');`);
// 	} catch (error) {
// 		log(db, `Could not delete old errors`, error);
// 	}
// };

// export const setupDatabase = (db: DB) => {
// 	db.execute(`
//     CREATE TABLE IF NOT EXISTS config (
//         key TEXT PRIMARY KEY,
//         value TEXT
//     );
//     CREATE TABLE IF NOT EXISTS products (
//         code TEXT PRIMARY KEY,
//         name TEXT,
//         product_id TEXT,
//         last_checked TEXT,
//         price REAL,
//         found INTEGER
//     );
//     CREATE TABLE IF NOT EXISTS errors (
//         id INTEGER PRIMARY KEY AUTOINCREMENT,
//         time TEXT,
//         message TEXT,
//         details TEXT,
//         code TEXT
//     );
//     CREATE TABLE IF NOT EXISTS logs (
//         time TEXT,
//         message TEXT
//     );
//     `);
// };

// export const writeLog = (db: DB, message: string) => {
// 	const now = new Date().toISOString();
// 	db.query('INSERT INTO logs (time, message) VALUES (?, ?)', [now, message]);
// };

// export const getLatestLogs = (db: DB, limit: number) => {
// 	return db.query<[string, string]>(
// 		'SELECT time, message FROM logs ORDER BY time DESC LIMIT ?',
// 		[limit],
// 	);
// };

process.on('exit', code => {
	console.log(`Process exited with code ${code}`);
	if (db) db.close()
});

export default db