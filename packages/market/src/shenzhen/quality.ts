import type { ShenzhenDeal } from "./client";
import { CITY_TOTAL, USAGE_TOTAL } from "./constants";

const DISTRICT_SUFFIX = /区$/u;

const businessKey = ({ dealDate, district, usage }: ShenzhenDeal): string =>
	`${dealDate}|${district}|${usage}`;

const laterRecordId = (a: ShenzhenDeal, b: ShenzhenDeal): string =>
	Number(a.sourceRecordId) > Number(b.sourceRecordId)
		? a.sourceRecordId
		: b.sourceRecordId;

/** 同一业务键出现多次时，保留官方序号最大（最后入库）的一条。 */
export const dedupeDeals = (
	deals: ShenzhenDeal[]
): { deals: ShenzhenDeal[]; duplicates: number } => {
	const latest = new Map<string, ShenzhenDeal>();
	for (const deal of deals) {
		const key = businessKey(deal);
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
 * 把“罗湖区”并入“罗湖”，同一天同用途的套数和面积相加。
 *
 * 官方在 2022 年 5 月至 8 月混用过两种区名，同一天的两行各记一部分成交，
 * 相加才等于全市合计，所以不能当成重复行只留一条。
 * 必须在 dedupeDeals 之后调用，否则重复入库的行会被加两遍。
 */
export const mergeDistrictAliases = (
	deals: ShenzhenDeal[]
): { deals: ShenzhenDeal[]; renamed: number } => {
	const merged = new Map<string, ShenzhenDeal>();
	let renamed = 0;
	for (const original of deals) {
		const deal = {
			...original,
			district: original.district.replace(DISTRICT_SUFFIX, ""),
		};
		if (deal.district !== original.district) {
			renamed += 1;
		}
		const key = businessKey(deal);
		const existing = merged.get(key);
		merged.set(
			key,
			existing
				? {
						...existing,
						dealCount: existing.dealCount + deal.dealCount,
						dealArea: existing.dealArea + deal.dealArea,
						sourceRecordId: laterRecordId(existing, deal),
					}
				: deal
		);
	}
	return { deals: [...merged.values()], renamed };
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
