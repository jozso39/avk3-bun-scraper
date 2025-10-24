import { DB } from 'sqlite';
import { log } from './web-logger.ts';
import { file } from 'bun';

/**
 * Try/Catch alternative.
 * Wraps a promise and returns a tuple containing either the resolved value or an error.
 *
 * @template T The type of the resolved value of the promise.
 * @param promise - The promise to handle.
 * @returns A promise that resolves to a tuple:
 * - `[undefined, T]` if the promise resolves successfully.
 * - `[Error]` if the promise is rejected.
 *
 * @example
 * const [err, data] = await catchError(fetchData());
 * if (err) {
 *   // handle error
 * }
 *  // use data
 */
export function catchError<T>(
	promise: Promise<T>,
): Promise<[undefined, T] | [Error]> {
	return promise.then(
		(data) => [undefined, data] as [undefined, T],
	).catch((error) => [error]);
}

/**
 * Creates or opens a file.
 * @param filePath The path to the file.
 * @returns A promise that resolves to a file handle.
 */
export const createOrOpenFile = async (db: DB, filePath: string) => {
	const file = Bun.file(filePath)
	if (!await file.exists()) log(db, 'Buffer file not found, creating a new one...');
	return file

};

/**
 * Processes the given price string by removing spaces, replacing commas with dots,
 * and calculating the price without VAT.
 *
 * @param {string} price - The price string to be processed.
 * @param {number} vat - The VAT percentage to be removed from the price.
 * @returns {string} - The price without VAT, formatted to two decimal places.
 */
export const processPrice = (price: string, vat: number): string => {
	const priceToNumber = parseFloat(
		price.replace(/\s/g, '').replace(',', '.'),
	);
	if (priceToNumber == null) return price + 'withVat';
	const priceWithoutVat = priceToNumber / (1 + (vat / 100));
	return priceWithoutVat.toFixed(2);
};

/**
 * Writes text to an open file.
 * @param file The file to write to.
 * @param encoder The text encoder to use.
 * @param text The text to write.
 */
export const writeToOpenFile = async (
	file: Deno.FsFile,
	encoder: TextEncoder,
	text: string,
) => {
	await file.write(
		encoder.encode(text),
	);
};

export const emojiArray: string[] = [
	'🌸',
	'🌼',
	'🌻',
	'🌹',
	'🌷',
	'🌺',
	'🥀',
	'🌱',
	'🌿',
	'🍀',
	'🍃',
	'🍂',
	'🍁',
	'🪻',
	'🪷',
	'🪴',
	'🌾',
	'🌵',
	'🌲',
	'🌳',
	'🐶',
	'🐱',
	'🐭',
	'🐹',
	'🐰',
	'🦊',
	'🐻',
	'🐼',
	'🐨',
	'🐯',
	'🦁',
	'🐮',
	'🐷',
	'🐸',
	'🐵',
	'🐔',
	'🐧',
	'🐦',
	'🐤',
	'🦆',
	'🦅',
	'🦉',
	'🦇',
	'🐺',
	'🐗',
	'🐴',
	'🦄',
	'🐝',
	'🐛',
	'🦋',
	'🍎',
	'🍏',
	'🍐',
	'🍊',
	'🍋',
	'🍌',
	'🍉',
	'🍇',
	'🍓',
	'🫐',
	'🍈',
	'🍒',
	'🍑',
	'🥭',
	'🍍',
	'🥥',
	'🥝',
	'🍅',
	'🍆',
	'🥑',
	'🥦',
	'🥬',
	'🥒',
	'🌶️',
	'🌽',
	'🥕',
	'🧄',
	'🧅',
	'🥔',
	'🍠',
	'🥜',
	'🌰',
	'🍄',
	'🥗',
	'🥚',
	'🫛',
	'🫑',
	'🫒',
	'🫚',
	'🫙',
	'🚗',
	'🚕',
	'🚙',
	'🚌',
	'🚎',
	'🏎️',
	'🚓',
	'🚑',
	'🚒',
	'🚐',
	'🚚',
	'🚛',
	'🚜',
	'🛵',
	'🏍️',
	'🚲',
	'🛴',
	'🚂',
	'✈️',
	'🚁',
	'❤️',
	'🧡',
	'💛',
	'💚',
	'💙',
	'💜',
	'🖤',
	'🤍',
	'🤎',
	'💖',
	'💗',
	'💓',
	'💞',
	'💕',
	'💝',
	'💘',
	'💟',
	'❣️',
	'💔',
	'💚',
];
