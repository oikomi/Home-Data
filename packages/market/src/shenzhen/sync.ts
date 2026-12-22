import type { Database } from "@Home-Data/db";
import { housingDealDaily } from "@Home-Data/db/schema/market";
import { sql } from "drizzle-orm";
import type { FetchShenzhenDealsOptions } from "./client";
import { fetchShenzhenDeals } from "./client";
import { SHENZHEN_SOURCE } from "./constants";
import { addDays, todayInShanghai } from "./dates";
import { getLatestShenzhenDate } from "./overview";
import {
	dedupeDeals,
	findInconsistentDates,
	mergeDistrictAliases,
} from "./quality";

/** 增量同步往回多取几天，覆盖官方事后的补录和修正。 */
const OVERLAP_DAYS = 7;
const INSERT_BATCH_SIZE = 1000;

export interface SyncShenzhenOptions
	extends Pick<FetchShenzhenDealsOptions, "appKey" | "fetchImpl"> {
	db: Database;
	/** 重新读取全部历史，而不是只取最近的入库。 */
	full?: boolean;
}

export interface SyncShenzhenResult {
	duplicates: number;
	fetched: number;
	inconsistentDates: string[];
	invalid: string[];
	latestDate: string | null;
	mode: "full" | "incremental";
	/** 区名带“区”字、已并入标准写法的行数。 */
	renamed: number;
	written: number;
}

export const syncShenzhenDeals = async ({
	db,
	full = false,
	...clientOptions
}: SyncShenzhenOptions): Promise<SyncShenzhenResult> => {
	const knownLatest = full ? null : await getLatestShenzhenDate(db);
	const { records, invalid } = await fetchShenzhenDeals({
		...clientOptions,
		...(knownLatest && {
			ingestedBetween: {
				from: addDays(knownLatest, -OVERLAP_DAYS),
				to: todayInShanghai(),
			},
		}),
	});
	const { deals: uniqueDeals, duplicates } = dedupeDeals(records);
	const { deals, renamed } = mergeDistrictAliases(uniqueDeals);

	// 先全部取回再一次性提交，页面不会读到只写了一半的数据。
	const written = await db.transaction(async (tx) => {
		let changed = 0;
		for (let start = 0; start < deals.length; start += INSERT_BATCH_SIZE) {
			const batch = deals
				.slice(start, start + INSERT_BATCH_SIZE)
				.map((deal) => ({ ...deal, sourceId: SHENZHEN_SOURCE.id }));
			// biome-ignore lint/performance/noAwaitInLoops: 同一个事务只有一条连接，语句只能依次执行
			const rows = await tx
				.insert(housingDealDaily)
				.values(batch)
				.onConflictDoUpdate({
					target: [
						housingDealDaily.sourceId,
						housingDealDaily.dealDate,
						housingDealDaily.district,
						housingDealDaily.usage,
					],
					set: {
						dealCount: sql`excluded.deal_count`,
						dealArea: sql`excluded.deal_area`,
						sourceRecordId: sql`excluded.source_record_id`,
						updatedAt: sql`now()`,
					},
					setWhere: sql`(${housingDealDaily.dealCount}, ${housingDealDaily.dealArea}) is distinct from (excluded.deal_count, excluded.deal_area)`,
				})
				.returning({ dealDate: housingDealDaily.dealDate });
			changed += rows.length;
		}
		return changed;
	});

	return {
		mode: knownLatest ? "incremental" : "full",
		fetched: records.length + invalid.length,
		written,
		duplicates,
		renamed,
		invalid,
		inconsistentDates: findInconsistentDates(deals),
		latestDate: await getLatestShenzhenDate(db),
	};
};
