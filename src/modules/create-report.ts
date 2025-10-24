import { join } from 'jsr:@std/path';
import { xlsx } from 'xlsx';
import { DB } from 'sqlite';
import { log } from './web-logger.ts';
import { format } from 'https://esm.sh/date-fns@4.1.0';

/**
 * Deletes the specified file from the /outputs directory.
 * @param fileName The name of the file to delete.
 */
export const deleteOutputFile = async (fileName: string) => {
	const outputDirPath = join(Deno.cwd(), 'outputs');
	const filePath = join(outputDirPath, fileName);
	try {
		await Deno.remove(filePath);
	} catch (error) {
		if (error instanceof Deno.errors.NotFound) {
			// File does not exist, ignore
		} else {
			throw error;
		}
	}
};

type dbEntry = {
	code: string;
	name: string | null;
	price: string | null;
};

/**
 * Creates a CSV report from the logs in the database.
 * @param db The database connection.
 */
export const createCsvReportFromLogs = async (
	db: DB,
) => {
	// const deleteOutput = deleteOutputFiles(outputDirPath);

	const queryStart = `SELECT code, name, price from products`;
	const notFoundQuery = ` WHERE found = 1`; // includeNotFoundInOutupt is now always false
	const queryEnd = ` ORDER BY code ASC`;
	const products: dbEntry[] = db.queryEntries(
		queryStart + notFoundQuery + queryEnd,
	);

	// split them into chunks per sheet
	const chunks: dbEntry[][] = [];
	const MAX_OUTPUT_LINES_PER_FILE = 500000; // Constant max lines per file
	for (let i = 0; i < products.length; i += MAX_OUTPUT_LINES_PER_FILE) {
		chunks.push(products.slice(i, i + MAX_OUTPUT_LINES_PER_FILE));
	}

	// save to output files
	const excelFile = xlsx.utils.book_new();
	for await (const [index, chunk] of chunks.entries()) {
		const worksheet = xlsx.utils.json_to_sheet(chunk);
		const sheetNum = index + 1;
		xlsx.utils.book_append_sheet(
			excelFile,
			worksheet,
			'Sheet' + sheetNum,
		);
		log(db, `Processed sheet ${sheetNum} of ${chunks.length}`);
	}

	const now = new Date();

	// Format the date for use in a filename
	const formattedDate = format(now, 'yyyy-MM-dd_HH:mm');
	const OUTPUT_DIR_PATH = 'outputs'; // Constant output directory path
	const outputPath = join(
		OUTPUT_DIR_PATH,
		`avk-prices-${formattedDate}.xlsx`,
	);
	log(db, `Saving sheets into a file ${outputPath}`);
	await xlsx.writeFile(excelFile, outputPath);

	log(db, `Successfully saved`);
};
