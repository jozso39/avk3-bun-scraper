import { DB } from 'sqlite';
import { log } from '../modules/web-logger.ts';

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

export const createQuery = (
	data: DbWriteQueue,
) => {
	const now = new Date().toISOString();
	switch (data.type) {
		// not setting last_checked to null so that it would find the products price afterwards
		case 'product-detail':
			return `UPDATE products SET name = '${data.name}', product_id = '${data.id}', last_checked = NULL, found = NULL WHERE code = '${data.code}'`;
		case 'product-price':
			return `UPDATE products SET price = ${data.price}, last_checked = '${now}', found = 1 WHERE code = '${data.code}'`;
		case 'product-not-found':
			return `UPDATE products SET last_checked = '${now}', found = 0 WHERE code = '${data.code}'`;
		case 'request-error':
			return `INSERT INTO errors (time, message, details, code) VALUES ('${now}', '${data.message}', '${data.detail}', '${data.code}');`;
		case 'remove-product-id':
			return `UPDATE products SET last_checked = '${now}', found = 0, product_id = NULL WHERE code = '${data.code}'`;
		default:
			throw new Error('Unknown data type');
	}
};

export const executeBufferQueries = async (db: DB) => {
	const BUFFER_PATH = '.buffer'; // Constant buffer file path
	// if buffer file exists
	let queries: string;
	try {
		queries = await Deno.readTextFile(BUFFER_PATH);
	} catch (err) {
		if (!(err instanceof Deno.errors.NotFound)) {
			throw new Error(String(err));
		}
		log(db, 'Buffer file probably doesnt exist, no queries to execute');
		return;
	}

	log(db, 'Un-executed queries found in buffer file, executing...');
	try {
		db.query(`BEGIN TRANSACTION`);
		db.execute(queries);
		db.query(`COMMIT`);
		log(db, 'queries executed successfully, removing buffer file');
		await Deno.remove(BUFFER_PATH);
	} catch (error) {
		if (
			error instanceof Error &&
			error.message.includes('database is locked')
		) {
			log(db, 'Database is locked:', error);
		} else {
			log(db, 'Error processing DB write queue:', error);
		}
		db.query(`ROLLBACK`);
	}
};

export const deleteOldErrors = (daysLimit: number, db: DB) => {
	try {
		db.query(`DELETE FROM errors 
WHERE time < datetime('now', '-${daysLimit} days');`);
	} catch (error) {
		log(db, `Could not delete old errors`, error);
	}
};

export const setupDatabase = (db: DB) => {
	db.execute(`
    CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    CREATE TABLE IF NOT EXISTS products (
        code TEXT PRIMARY KEY,
        name TEXT,
        product_id TEXT,
        last_checked TEXT,
        price REAL,
        found INTEGER
    );
    CREATE TABLE IF NOT EXISTS errors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        time TEXT,
        message TEXT,
        details TEXT,
        code TEXT
    );
    CREATE TABLE IF NOT EXISTS logs (
        time TEXT,
        message TEXT
    );
    `);
};

export const writeLog = (db: DB, message: string) => {
	const now = new Date().toISOString();
	db.query('INSERT INTO logs (time, message) VALUES (?, ?)', [now, message]);
};

export const getLatestLogs = (db: DB, limit: number) => {
	return db.query<[string, string]>(
		'SELECT time, message FROM logs ORDER BY time DESC LIMIT ?',
		[limit],
	);
};
