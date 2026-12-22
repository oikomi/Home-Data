import { describe, expect, it } from "bun:test";
import type { OverviewRow } from "./overview";
import { buildShenzhenOverview } from "./overview";

const row = (
	dealDate: string,
	district: string,
	usage: string,
	dealCount: number
): OverviewRow => ({
	dealDate,
	district,
	usage,
	dealCount,
	dealArea: dealCount * 100,
});

const fullWeek = (startDay: number, dailyCount: number): OverviewRow[] =>
	Array.from({ length: 7 }, (_, index) => {
		const dealDate = `2030-01-${String(startDay + index).padStart(2, "0")}`;
		return [
			row(dealDate, "全市", "全部", dailyCount + 1),
			row(dealDate, "全市", "住宅", dailyCount),
			row(dealDate, "南山", "住宅", dailyCount),
		];
	}).flat();

describe("buildShenzhenOverview", () => {
	it("总数只取全市行，不与各区重复相加", () => {
		const overview = buildShenzhenOverview(fullWeek(8, 10), {
			latestDate: "2030-01-14",
			days: 7,
			usage: "住宅",
		});

		expect(overview.period).toEqual({ from: "2030-01-08", to: "2030-01-14" });
		expect(overview.total).toEqual({ dealCount: 70, dealArea: 7000 });
		expect(overview.districts).toEqual([
			{ district: "南山", dealCount: 70, dealArea: 7000, share: 1 },
		]);
	});

	it("没发布的日期为 null，发布了但该用途没有成交的日期为 0", () => {
		const overview = buildShenzhenOverview(
			[
				row("2030-01-14", "全市", "全部", 5),
				row("2030-01-12", "全市", "全部", 4),
				row("2030-01-12", "全市", "办公", 4),
			],
			{ latestDate: "2030-01-14", days: 7, usage: "办公" }
		);

		const byDate = new Map(
			overview.daily.map((day) => [day.date, day.dealCount])
		);
		expect(overview.daily).toHaveLength(7);
		expect(byDate.get("2030-01-14")).toBe(0);
		expect(byDate.get("2030-01-13")).toBeNull();
		expect(byDate.get("2030-01-12")).toBe(4);
		expect(overview.publishedDays).toBe(2);
	});

	it("日均只按已发布的天数计算", () => {
		const overview = buildShenzhenOverview(
			[
				row("2030-01-14", "全市", "全部", 6),
				row("2030-01-12", "全市", "全部", 4),
			],
			{ latestDate: "2030-01-14", days: 7, usage: "全部" }
		);

		expect(overview.averagePerDay).toBe(5);
	});

	it("两个周期都完整时给出日均变化", () => {
		const overview = buildShenzhenOverview(
			[...fullWeek(1, 10), ...fullWeek(8, 15)],
			{ latestDate: "2030-01-14", days: 7, usage: "住宅" }
		);

		expect(overview.changeFromPrevious).toBeCloseTo(0.5);
	});

	it("上一周期缺数据时不给出变化", () => {
		const overview = buildShenzhenOverview(
			[...fullWeek(1, 10).slice(6), ...fullWeek(8, 15)],
			{ latestDate: "2030-01-14", days: 7, usage: "住宅" }
		);

		expect(overview.changeFromPrevious).toBeNull();
	});

	it("各区按成交套数从多到少排列，并给出占比", () => {
		const overview = buildShenzhenOverview(
			[
				row("2030-01-14", "全市", "全部", 4),
				row("2030-01-14", "福田", "全部", 1),
				row("2030-01-14", "南山", "全部", 3),
			],
			{ latestDate: "2030-01-14", days: 7, usage: "全部" }
		);

		expect(
			overview.districts.map(({ district, share }) => [district, share])
		).toEqual([
			["南山", 0.75],
			["福田", 0.25],
		]);
	});
});
