import { Task } from './old/get-products-list.ts';
import {
	createQuery,
	DbWriteProductNotFound,
	DbWriteQueue,
	DbWriteRequestError,
} from '../db/connection.ts';
import { emojiArray, processPrice } from './modules.ts';
import { writeToOpenFile } from './modules.ts';
import { RequestMonitor } from './request-monitoring.ts';
import { catchError } from './modules.ts';
import { log } from './web-logger.ts';
import { DB } from 'sqlite';

type ProductDetailsResponseBodyProduct = {
	Id: string;
	Name: string;
	Code: string;
	ReferenceCode: string;
	Image: string;
	UrlImage: string;
	ImageVirtual: string;
	Type: string;
	TypeId: number;
	HighlightedText: string;
	FilterId: string;
	Link: string;
	Price: string;
	PriceVat: string;
	LoadUserPrice: boolean;
	LoadRetailPrice: boolean;
	Disponibility?: null;
	LoadDisponibility: boolean;
	LoadElitDisponibility: boolean;
	LoadElitCarDisponibility: boolean;
	TimeAvailabilities?: null;
};

type ProductDetailsResponseBody = {
	json():
		| ProductDetailsResponseBody
		| PromiseLike<ProductDetailsResponseBody>;
	exists: boolean;
	restrictionApplied: boolean;
	searchText: string;
	products: ProductDetailsResponseBodyProduct[];
};
const encoder = new TextEncoder();

/**
 * Saves a query to the buffer file.
 * @param file The buffer file.
 * @param queryData The data to write to the buffer file.
 */
const saveQueryToBuffer = async (
	file: Deno.FsFile,
	queryData: DbWriteQueue,
) => {
	const query = createQuery(queryData);
	await writeToOpenFile(file, encoder, query + ';\n');
};

/**
 * Makes a request to the product details API.
 * @param db The database connection.
 * @param productCode The product code to search for.
 * @param monitor The request monitor.
 * @param bufferFile The buffer file.
 */
const productDetailsRequest = async (
	db: DB,
	productCode: string,
	monitor: RequestMonitor,
	bufferFile: Deno.FsFile,
) => {
	const [error, response] = await catchError(fetch(
		'https://www.autokelly.cz/Search2/Product/Data',
		{
			method: 'POST',
			headers: {
				'content-type': 'application/json',
			},
			body: JSON.stringify({
				searchText: productCode,
				'pathIds': '',
				'exclude': false,
			}),
		},
	));

	if (error) {
		log(db, '🚨', productCode, 'unexpected error!', error);
		const data: DbWriteRequestError = {
			type: 'request-error',
			code: productCode,
			message: 'unexpected error',
			detail: String(error),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}

	monitor.trackRequest();
	if (response.status != 200) {
		log(db, '🚨', 'request.status != 200 for ' + productCode);

		const data: DbWriteRequestError = {
			type: 'request-error',
			code: productCode,
			message: 'request.status != 200 for ' + productCode,
			detail: await response
				.json(),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}
	const responseBody = await response
		.json() as ProductDetailsResponseBody;

	if (!responseBody.exists) {
		monitor.trackProduct();
		const data: DbWriteProductNotFound = {
			type: 'product-not-found',
			code: productCode,
		};
		return await saveQueryToBuffer(bufferFile, data);
	}
	if (!responseBody.products) {
		log(
			db,
			'❌',
			productCode,
			'responseBody.products doesnt exist for ',
		);
		const data: DbWriteRequestError = {
			type: 'request-error',
			code: productCode,
			message: 'responseBody.products doesnt exist',
			detail: await response.json(),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}

	const foundProducts = responseBody.products.filter((product) =>
		product.Type === 'LKQ kód' &&
		product.Code === productCode
	);

	const deduplicatedProducts = [
		...new Map(
			foundProducts.map((
				product,
			) => [product.Id, product]),
		)
			.values(),
	];

	if (deduplicatedProducts.length == 0) {
		monitor.trackProduct();
		// Product not found - no verbose logging needed

		const data = {
			type: 'product-not-found',
			code: productCode,
		} as DbWriteProductNotFound;
		return await saveQueryToBuffer(bufferFile, data);
	}
	if (deduplicatedProducts.length == 1) {
		monitor.trackProduct();
		const data: DbWriteQueue = {
			type: 'product-detail',
			code: productCode,
			id: deduplicatedProducts[0].Id,
			name: deduplicatedProducts[0].Name.replace(/'/g, ' '),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}
	if (deduplicatedProducts.length > 1) {
		console.warn(
			`🔢`,
			productCode,
			`more than 1 product found`,
		);
		const data: DbWriteRequestError = {
			type: 'request-error',
			code: productCode,
			message: 'more than 1 product found',
			detail: await response.json(),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}
	log(
		db,
		'🚨',
		productCode,
		`UNEXPECTED ERROR WHEN RESEARCHING`,
	);
	const data: DbWriteRequestError = {
		type: 'request-error',
		code: productCode,
		message: 'unexpected error',
		detail: JSON.stringify(deduplicatedProducts),
	};
	return await saveQueryToBuffer(bufferFile, data);
};

/**
 * Processes the given task.
 * @param db The database connection.
 * @param task The task to process.
 * @param monitor The request monitor.
 * @param bufferFile The buffer file.
 */
export const processTasks = async (
	db: DB,
	task: Task,
	monitor: RequestMonitor,
	bufferFile: Deno.FsFile,
) => {
	// Track task progress
	monitor.trackTask();

	const vat = 21;
	if (task.name === 'find-details' && task.code) {
		return await productDetailsRequest(
			db,
			task.code,
			monitor,
			bufferFile,
		);
	} else if (task.name === 'find-price' && task.data) {
		return await productPriceRequest(
			db,
			task.data,
			monitor,
			bufferFile,
			vat,
			null,
		);
	} else {
		console.warn('🚨', 'task is outside of processing task condifitons');
		console.warn('task:', task);
		return;
	}
};

type Product = { code: string; id: string; name?: string };

/**
 * Processes the response from the product price API.
 * @param db The database connection.
 * @param responseContent The content of the response.
 * @param products The products that were requested.
 * @param bufferFile The buffer file.
 * @param vat The VAT rate.
 * @param monitor The request monitor.
 */
const processPricesResponse = async (
	responseContent: { ProductId: string; Price: string; PriceVat: string }[],
	products: Product[],
	bufferFile: Deno.FsFile,
	vat: number,
	monitor: RequestMonitor,
) => {
	for (const response of responseContent) {
		monitor.trackProduct();
		const code = products.find((product) =>
			product.id === String(response.ProductId)
		)?.code;
		if (!code) continue;
		if (response.PriceVat === 'Tel.') {
			const data: DbWriteProductNotFound = {
				type: 'product-not-found',
				code,
			};
			await saveQueryToBuffer(bufferFile, data);
			continue;
		}
		const data: DbWriteQueue = {
			type: 'product-price',
			code,
			id: response.ProductId,
			price: processPrice(response.PriceVat, vat),
		};
		await saveQueryToBuffer(bufferFile, data);
	}
};

/**
 * Makes a request to the product price API.
 * @param db The database connection.
 * @param products The products to get the price for.
 * @param monitor The request monitor.
 * @param bufferFile The buffer file.
 * @param vat The VAT rate.
 * @param groupEmoji The emoji to use for the group.
 */
export const productPriceRequest = async (
	db: DB,
	products: Product[],
	monitor: RequestMonitor,
	bufferFile: Deno.FsFile,
	vat: number,
	groupEmoji: string | null,
) => {
	const productIds = products.map((product) => product.id);
	const [fetchError, response] = await catchError(
		fetch(
			'https://www.autokelly.cz/RetailPrice/Data',
			{
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					'referer': 'https://www.autokelly.cz',
				},
				body: JSON.stringify({
					productIds,
				}),
			},
		),
	);
	if (fetchError) {
		log(db, 'Request error when getting price');
		console.trace(fetchError);
		const data: DbWriteRequestError = {
			type: 'request-error',
			message: 'Request error when getting price for ids ' +
				productIds.join(','),
			detail: String(fetchError),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}
	monitor.trackRequest();

	const [jsonError, responseBody] = await catchError(response.json());

	if (response.status === 500) {
		// when only one 1 product errored, remove the ID from the database, because it doesnt exist anymore
		if (productIds.length === 1) {
			return await saveQueryToBuffer(bufferFile, {
				type: 'remove-product-id',
				code: productIds[0],
			});
		}
		// split the current list of products into 2 arrays and request their prices again ()
		const emoji = groupEmoji ??
			emojiArray[Math.floor(Math.random() * emojiArray.length)];
		log(
			db,
			`Getting price for ${productIds.length} products at once threw ERROR, splitting group ${emoji} into 2 and running again.`,
		);

		const mid = Math.floor(products.length / 2);
		const firstHalf = products.slice(0, mid);
		const secondHalf = products.slice(mid);

		await productPriceRequest(
			db,
			firstHalf,
			monitor,
			bufferFile,
			vat,
			emoji,
		);
		await productPriceRequest(
			db,
			secondHalf,
			monitor,
			bufferFile,
			vat,
			emoji,
		);
		return;
	}

	if (jsonError) {
		log(db, 'Parsing error when parsing price request to JSON');
		console.trace(jsonError);
		const data: DbWriteRequestError = {
			type: 'request-error',
			message:
				'Parsing error when parsing price request to JSON for ids ' +
				productIds.join(','),
			detail: String(fetchError),
		};
		return await saveQueryToBuffer(bufferFile, data);
	}

	return await processPricesResponse(
		responseBody.Content,
		products,
		bufferFile,
		vat,
		monitor,
	);
};
