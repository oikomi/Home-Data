import { describe, expect, it } from "bun:test";

import type { ShenzhenDeal } from "./client";
import {
	dedupeDeals,
	findInconsistentDates,
	mergeDistrictAliases,
} from "./quality";

const deal = (overrides: Partial<ShenzhenDeal>): ShenzhenDeal => ({
	sourceRecordId: "1",
	dealDate: "2030-01-02",
	district: "全市",
	usage: "全部",
	dealCount: 5,
	dealArea: 500,
	...overrides,
});

describe("dedupeDeals", () => {
	it("同一天、同区、同用途只保留序号最大的一条", () => {
		const result = dedupeDeals([
			deal({ sourceRecordId: "9", dealCount: 1 }),
			deal({ sourceRecordId: "10", dealCount: 2 }),
			deal({ sourceRecordId: "3", usage: "住宅" }),
		]);

		expect(result.duplicates).toBe(1);
		expect(result.deals).toHaveLength(2);
		expect(result.deals.find((item) => item.usage === "全部")?.dealCount).toBe(
			2
		);
	});
});

describe("mergeDistrictAliases", () => {
	it("同一天同用途的“罗湖”和“罗湖区”相加，而不是只留一条", () => {
		const result = mergeDistrictAliases([
			deal({
				sourceRecordId: "9",
				district: "罗湖",
				dealCount: 2,
				dealArea: 150,
			}),
			deal({
				sourceRecordId: "10",
				district: "罗湖区",
				dealCount: 3,
				dealArea: 250,
			}),
		]);

		expect(result).toEqual({
			renamed: 1,
			deals: [
				deal({
					sourceRecordId: "10",
					district: "罗湖",
					dealCount: 5,
					dealArea: 400,
				}),
			],
		});
	});

	it("只有带“区”字的一行时改名，不同日期和用途不合并", () => {
		const result = mergeDistrictAliases([
			deal({ district: "罗湖区", usage: "住宅" }),
			deal({ district: "罗湖", usage: "商业" }),
			deal({ district: "罗湖", usage: "住宅", dealDate: "2030-01-03" }),
			deal({}),
		]);

		expect(result.renamed).toBe(1);
		expect(result.deals.map((item) => item.district)).toEqual([
			"罗湖",
			"罗湖",
			"罗湖",
			"全市",
		]);
	});
});

describe("findInconsistentDates", () => {
	it("各区之和等于全市时视为一致", () => {
		expect(
			findInconsistentDates([
				deal({}),
				deal({ district: "南山", dealCount: 2 }),
				deal({ district: "福田", dealCount: 3 }),
			])
		).toEqual([]);
	});

	it("找出合计对不上、以及缺少全市行的日期", () => {
		expect(
			findInconsistentDates([
				deal({}),
				deal({ district: "南山", dealCount: 4 }),
				deal({ dealDate: "2030-01-03", district: "福田", dealCount: 3 }),
			])
		).toEqual(["2030-01-02", "2030-01-03"]);
	});
});
