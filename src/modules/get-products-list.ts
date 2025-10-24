import { parse } from '@std/csv';
import { DB } from 'sqlite';
import { ConfigSettings } from '../config/config.ts';
import { log } from './web-logger.ts';

export type ProductItem = {
	code: string;
	id?: string;
};

type DbProductEntry = {
	code: string;
	name: string;
	product_id: string;
	last_checked: string;
	price: number;
	found: number;
};
export type Product = {
	code: string;
	name: string | null;
	productId: string | null;
	lastChecked: string;
	price: number | null;
	found: boolean;
};

type GetPriceProductData = { code: string; id: string; name: string };

/**
 * Gets the product sets from the database.
 * @param config The application configuration.
 * @param db The database connection.
 * @returns An object containing the found and not found products.
 */
export const getProductSetsFromDb = (
	config: ConfigSettings,
	db: DB,
): {
	foundProducts: Set<GetPriceProductData>;
	notFoundProducts: Set<string>;
} => {
	const timeConditionQuery = config.daysLookBack > 0
		? ` AND last_checked < datetime('now', '-${config.daysLookBack} days')`
		: '';

	const foundProducts: DbProductEntry[] = config.searchForFound
		? db.queryEntries(
			'SELECT code, product_id, name FROM products WHERE code IS NOT NULL' +
				timeConditionQuery + ` AND product_id IS NOT NULL`,
		)
		: [];
	log(
		db,
		`Will search for ${
			Intl.NumberFormat().format(foundProducts.length)
		} of previously found products.`,
	);
	const notFoundProducts: DbProductEntry[] = config.searchForNotFound
		? db.queryEntries(
			'SELECT code FROM products WHERE code IS NOT NULL' +
				timeConditionQuery + ` AND product_id IS NULL`,
		)
		: [];
	log(
		db,
		`Will search for ${
			Intl.NumberFormat().format(notFoundProducts.length)
		} of never found products.`,
	);

	const foundSet = new Set(foundProducts.map((row) => {
		return {
			code: row.code,
			name: row.name,
			id: row.product_id,
		};
	}));

	const notFoundCodes = new Set(notFoundProducts.map((row) => row.code));

	return {
		foundProducts: foundSet,
		notFoundProducts: notFoundCodes,
	};
};

export type Task = {
	name: 'find-price';
	data: GetPriceProductData[];
} | {
	name: 'find-details';
	code: string;
};

/**
 * Gets the product set from the CSV file.
 * @param config The application configuration.
 * @param db The database connection.
 * @returns A set of product codes.
 */
export const getProductSetFromCsv = async (
	config: ConfigSettings,
	db: DB,
): Promise<Set<string>> => {
	const inputDataPath = 'input_data.csv';
	if (!config.searchForNew) {
		log(db, `Will not search for new products.`);
		return new Set();
	}
	const alreadySearchedProducts = new Set(
		db.query('SELECT code FROM products').flat(),
	);

	const productListFileContent = await Deno.readTextFile(
		inputDataPath,
	);

	const productsFromInput = parse(productListFileContent).toSpliced(0, 1)
		.flat().filter((line) => line !== '');
	const uniqueProducts = new Set(productsFromInput).difference(
		alreadySearchedProducts,
	);
	log(
		db,
		`Will search for ${
			Intl.NumberFormat().format(uniqueProducts.size)
		} new products.`,
	);

	return uniqueProducts;
};

/**
 * Creates stacks of product IDs.
 * @param ids The set of product IDs.
 * @param stackSize The size of each stack.
 * @returns An array of arrays of product IDs.
 */
export const createIdStacks = (
	ids: Set<GetPriceProductData>,
	stackSize: number,
): GetPriceProductData[][] => {
	const arr = Array.from(ids);
	return Array.from(
		{ length: Math.ceil(ids.size / stackSize) },
		(_, index) => arr.slice(index * stackSize, (index + 1) * stackSize),
	);
};

/**
 * Adds new products to the database.
 * @param newProducts The set of new product codes.
 * @param db The database connection.
 */
const addNewProductsToDb = (newProducts: Set<string>, db: DB) => {
	db.query(`BEGIN TRANSACTION;`);
	newProducts.forEach((product) => {
		db.query(
			`INSERT INTO products (code, last_checked, found) VALUES ('${product}', NULL, NULL)`,
		);
	});
	db.query(`COMMIT`);
};

/**
 * Creates the tasks for the application.
 * @param config The application configuration.
 * @param db The database connection.
 * @returns A set of tasks.
 */
export const createTasks = async (
	config: ConfigSettings,
	db: DB,
): Promise<Set<Task>> => {
	const startTime = new Date().valueOf();

	log(
		db,
		'Creating task list from logs and input list, this might take a while...',
	);
	const [productsFromList, productsFromDatabase] = await Promise.all([
		getProductSetFromCsv(config, db),
		getProductSetsFromDb(config, db),
	]);

	const tasks: Set<Task> = new Set();

	const newOrNotFoundProducts = productsFromList.union(
		productsFromDatabase.notFoundProducts,
	);

	const foundCodes = new Set(
		Array.from(productsFromDatabase.foundProducts).map((product) =>
			product.code
		),
	);

	// save the new codes to database to make it easier for editing new entries
	const onlyNewCodes = productsFromList.difference(foundCodes).difference(
		productsFromDatabase.notFoundProducts,
	);
	addNewProductsToDb(onlyNewCodes, db);

	for (const code of newOrNotFoundProducts) {
		tasks.add({ name: 'find-details', code });
	}

	const idStacks = createIdStacks(
		productsFromDatabase.foundProducts,
		config.idStackSize,
	);
	for (const stack of idStacks) {
		tasks.add({ name: 'find-price', data: stack });
	}

	const endTime = new Date().valueOf();
	log(db, `Creating task list took ${endTime - startTime} ms.`);
	log(db, `Will perform approximately ${tasks.size} requests.`);

	return tasks;
};
