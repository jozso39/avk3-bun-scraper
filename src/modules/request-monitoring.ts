import { DB } from 'sqlite';
import { log } from './web-logger.ts';

export class RequestMonitor {
	private requestTimes: number[] = [];
	private productsTimes: number[] = [];
	private intervalId: number | undefined;
	private intervalLength: number = 60 * 1000;
	private db: DB;
	private totalTasks: number = 0;
	private completedTasks: number = 0;

	constructor(db: DB) {
		this.db = db;
		this.startMonitoring(this.requestTimes, this.productsTimes);
	}

	setTotalTasks(total: number) {
		this.totalTasks = total;
		this.completedTasks = 0;
	}

	trackTask() {
		this.completedTasks++;
	}

	trackRequest() {
		this.requestTimes.push(Date.now());
	}
	trackProduct() {
		this.productsTimes.push(Date.now());
	}

	private countInInterval(itemCount: number[]): number {
		const now = Date.now();
		const oneSecondAgo = now - this.intervalLength;
		itemCount = itemCount.filter((time) => time > oneSecondAgo);
		return itemCount.length;
	}

	private startMonitoring(requests: number[], products: number[]) {
		this.intervalId = setInterval(() => {
			const requestCount = this.countInInterval(requests);
			const productCount = this.countInInterval(products);
			const remaining = this.totalTasks - this.completedTasks;

			log(
				this.db,
				`📦 got ${productCount} products with ${requestCount} reqs/min - ${remaining} reqs remain`,
			);
		}, this.intervalLength);
	}

	stop() {
		if (this.intervalId) {
			clearInterval(this.intervalId);
		}
	}
}
