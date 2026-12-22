import type { ShenzhenDeal } from "./client";
import { CITY_TOTAL, USAGE_TOTAL } from "./constants";

/** 同一业务键出现多次时，保留官方序号最大（最后入库）的一条。 */
export const dedupeDeals = (
	deals: ShenzhenDeal[]
): { deals: ShenzhenDeal[]; duplicates: number } => {
	const latest = new Map<string, ShenzhenDeal>();
	for (const deal of deals) {
		const key = `${deal.dealDate}|${deal.district}|${deal.usage}`;
		const existing = latest.get(key);
		if (
			!existing ||
			Number(deal.sourceRecordId) > Number(existing.sourceRecordId)
		) {
			latest.set(key, deal);
		}
	}
	return {
		deals: [...latest.values()],
		duplicates: deals.length - latest.size,
	};
};

/**
 * 找出“全市”与各区之和对不上的日期，包括缺少全市行的日期。
 *
 * 页面上的总数直接取官方的全市行，这个检查用来发现口径变化或漏数据。
 */
export const findInconsistentDates = (deals: ShenzhenDeal[]): string[] => {
	const cityCounts = new Map<string, number>();
	const districtSums = new Map<string, number>();
	for (const deal of deals) {
		if (deal.usage !== USAGE_TOTAL) {
			continue;
		}
		if (deal.district === CITY_TOTAL) {
			cityCounts.set(deal.dealDate, deal.dealCount);
		} else {
			districtSums.set(
				deal.dealDate,
				(districtSums.get(deal.dealDate) ?? 0) + deal.dealCount
			);
		}
	}
	const dates = new Set([...cityCounts.keys(), ...districtSums.keys()]);
	return [...dates]
		.filter((date) => cityCounts.get(date) !== (districtSums.get(date) ?? 0))
		.sort();
};
