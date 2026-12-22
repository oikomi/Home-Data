import "varlock/auto-load";

import { createDb } from "@Home-Data/db";

import { ENV } from "../env";
import { readShenzhenConfig } from "../shenzhen/config";
import { syncShenzhenDeals } from "../shenzhen/sync";

const PREVIEW_LIMIT = 5;

const preview = (items: string[]): string => {
	const shown = items.slice(0, PREVIEW_LIMIT).join("；");
	return items.length > PREVIEW_LIMIT ? `${shown} 等` : shown;
};

/** Drizzle 的报错只有 SQL，真正的原因（连不上、缺表等）在 cause 里。 */
const describeFailure = (error: unknown): string => {
	if (!(error instanceof Error)) {
		return String(error);
	}
	return error.cause
		? `${error.message}\n原因：${String(error.cause)}`
		: error.message;
};

const main = async (): Promise<void> => {
	const { appKey } = await readShenzhenConfig();
	const db = createDb(ENV);
	try {
		const result = await syncShenzhenDeals({
			db,
			appKey,
			full: process.argv.includes("--full"),
		});
		const lines = [
			`深圳二手房成交：${result.mode === "full" ? "全量" : "增量"}同步完成`,
			`读取 ${result.fetched} 行，新增或更新 ${result.written} 行，数据截至 ${result.latestDate ?? "无"}`,
		];
		if (result.duplicates > 0) {
			lines.push(`跳过重复行 ${result.duplicates} 行`);
		}
		if (result.renamed > 0) {
			lines.push(`统一区名写法 ${result.renamed} 行`);
		}
		if (result.invalid.length > 0) {
			lines.push(
				`跳过无效行 ${result.invalid.length} 行：${preview(result.invalid)}`
			);
		}
		if (result.inconsistentDates.length > 0) {
			lines.push(
				`注意：${result.inconsistentDates.length} 天的全市合计与各区之和不一致：${preview(result.inconsistentDates)}`
			);
		}
		process.stdout.write(`${lines.join("\n")}\n`);
	} finally {
		await db.$client.end();
	}
};

try {
	await main();
} catch (error) {
	process.stderr.write(`同步失败：${describeFailure(error)}\n`);
	process.exitCode = 1;
}
