import type { Database } from "@Home-Data/db";
import { housingDealDaily } from "@Home-Data/db/schema/market";
import { and, eq, gte, inArray, lte, max } from "drizzle-orm";
import type { PeriodDays, ShenzhenUsage } from "./constants";
import { CITY_TOTAL, SHENZHEN_SOURCE, USAGE_TOTAL } from "./constants";
import { addDays } from "./dates";

/**
 * 两个周期都至少有这个比例的日期已发布，才比较涨跌。
 * 缺的日期太多时，日均会被工作日和周末的差别带偏。
 */
const MIN_COVERAGE_TO_COMPARE = 0.9;

export interface OverviewRow {
	dealArea: number;
	dealCount: number;
	dealDate: string;
	district: string;
	usage: string;
}

interface OverviewInput {
	days: PeriodDays;
	latestDate: string;
	usage: ShenzhenUsage;
}

export interface DailyPoint {
	date: string;
	/** null 表示官方没有发布这一天，和 0 套不同。 */
	dealArea: number | null;
	dealCount: number | null;
}

export interface DistrictTotal {
	dealArea: number;
	dealCount: number;
	district: string;
	share: number;
}

export interface ShenzhenOverview {
	averagePerDay: number | null;
	changeFromPrevious: number | null;
	daily: DailyPoint[];
	districts: DistrictTotal[];
	period: { from: string; to: string };
	publishedDays: number;
	total: { dealArea: number; dealCount: number };
}

const listDates = (from: string, days: number): string[] =>
	Array.from({ length: days }, (_, index) => addDays(from, index));

const average = (values: number[]): number | null =>
	values.length === 0
		? null
		: values.reduce((sum, value) => sum + value, 0) / values.length;

const isPublished = (
	point: DailyPoint
): point is DailyPoint & { dealArea: number; dealCount: number } =>
	point.dealCount !== null;

/** 官方不发布 0 套的行，所以要靠“全市 + 全部”这一行判断当天是否已发布。 */
const buildDaily = (
	rows: OverviewRow[],
	dates: string[],
	usage: ShenzhenUsage
): DailyPoint[] => {
	const cityRows = rows.filter((row) => row.district === CITY_TOTAL);
	const publishedDates = new Set(
		cityRows
			.filter((row) => row.usage === USAGE_TOTAL)
			.map((row) => row.dealDate)
	);
	const usageRows = new Map(
		cityRows
			.filter((row) => row.usage === usage)
			.map((row) => [row.dealDate, row])
	);
	return dates.map((date) => {
		if (!publishedDates.has(date)) {
			return { date, dealCount: null, dealArea: null };
		}
		const row = usageRows.get(date);
		return {
			date,
			dealCount: row?.dealCount ?? 0,
			dealArea: row?.dealArea ?? 0,
		};
	});
};

const buildDistricts = (rows: OverviewRow[]): DistrictTotal[] => {
	const totals = new Map<string, { dealArea: number; dealCount: number }>();
	let grandTotal = 0;
	for (const row of rows) {
		const current = totals.get(row.district) ?? { dealArea: 0, dealCount: 0 };
		totals.set(row.district, {
			dealArea: current.dealArea + row.dealArea,
			dealCount: current.dealCount + row.dealCount,
		});
		grandTotal += row.dealCount;
	}
	return [...totals]
		.map(([district, total]) => ({
			district,
			...total,
			share: grandTotal === 0 ? 0 : total.dealCount / grandTotal,
		}))
		.sort((a, b) => b.dealCount - a.dealCount);
};

const compareAverages = (
	current: DailyPoint[],
	previous: DailyPoint[]
): number | null => {
	const currentCounts = current.filter(isPublished).map((p) => p.dealCount);
	const previousCounts = previous.filter(isPublished).map((p) => p.dealCount);
	const minimumDays = current.length * MIN_COVERAGE_TO_COMPARE;
	const hasEnoughDays =
		currentCounts.length >= minimumDays && previousCounts.length >= minimumDays;
	const currentAverage = average(currentCounts);
	const previousAverage = average(previousCounts);
	if (!(hasEnoughDays && currentAverage !== null && previousAverage)) {
		return null;
	}
	return currentAverage / previousAverage - 1;
};

export const buildShenzhenOverview = (
	rows: OverviewRow[],
	{ days, latestDate, usage }: OverviewInput
): ShenzhenOverview => {
	const from = addDays(latestDate, 1 - days);
	const daily = buildDaily(rows, listDates(from, days), usage);
	const previousDaily = buildDaily(
		rows,
		listDates(addDays(from, -days), days),
		usage
	);
	const published = daily.filter(isPublished);

	return {
		period: { from, to: latestDate },
		daily,
		publishedDays: published.length,
		total: {
			dealCount: published.reduce((sum, point) => sum + point.dealCount, 0),
			dealArea: published.reduce((sum, point) => sum + point.dealArea, 0),
		},
		averagePerDay: average(published.map((point) => point.dealCount)),
		changeFromPrevious: compareAverages(daily, previousDaily),
		districts: buildDistricts(
			rows.filter(
				(row) =>
					row.district !== CITY_TOTAL &&
					row.usage === usage &&
					row.dealDate >= from
			)
		),
	};
};

export const getLatestShenzhenDate = async (
	db: Database
): Promise<string | null> => {
	const [result] = await db
		.select({ latest: max(housingDealDaily.dealDate) })
		.from(housingDealDaily)
		.where(
			and(
				eq(housingDealDaily.sourceId, SHENZHEN_SOURCE.id),
				eq(housingDealDaily.district, CITY_TOTAL),
				eq(housingDealDaily.usage, USAGE_TOTAL)
			)
		);
	return result?.latest ?? null;
};

/** 还没有同步过数据时返回 null。 */
export const getShenzhenOverview = async (
	db: Database,
	{ days, usage }: { days: PeriodDays; usage: ShenzhenUsage }
): Promise<ShenzhenOverview | null> => {
	const latestDate = await getLatestShenzhenDate(db);
	if (!latestDate) {
		return null;
	}
	const rows = await db
		.select({
			dealDate: housingDealDaily.dealDate,
			district: housingDealDaily.district,
			usage: housingDealDaily.usage,
			dealCount: housingDealDaily.dealCount,
			dealArea: housingDealDaily.dealArea,
		})
		.from(housingDealDaily)
		.where(
			and(
				eq(housingDealDaily.sourceId, SHENZHEN_SOURCE.id),
				inArray(housingDealDaily.usage, [usage, USAGE_TOTAL]),
				gte(housingDealDaily.dealDate, addDays(latestDate, 1 - days * 2)),
				lte(housingDealDaily.dealDate, latestDate)
			)
		);
	return buildShenzhenOverview(rows, { days, latestDate, usage });
};
