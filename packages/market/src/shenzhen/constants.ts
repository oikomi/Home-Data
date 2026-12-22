export const SHENZHEN_SOURCE = {
	id: "sz-opendata-resale-daily",
	name: "深圳市政府数据开放平台",
	publisher: "深圳市住房和建设局",
	dataset: "二手房成交信息（按日统计）",
	datasetUrl:
		"https://opendata.sz.gov.cn/data/dataSet/toDataDetails/29200_01903513",
	apiUrl: "https://opendata.sz.gov.cn/api/29200_01903513/1/service.xhtml",
	/** 平台条款要求注明来源，且不得转让原始数据；核对条款的日期。 */
	termsReviewedOn: "2026-12-22",
} as const;

/** 官方汇总行的取值：全市 = 各区之和，全部 = 各用途之和。 */
export const CITY_TOTAL = "全市";
export const USAGE_TOTAL = "全部";

export const SHENZHEN_USAGES = [
	"住宅",
	"商业",
	"办公",
	"其他",
	USAGE_TOTAL,
] as const;
export type ShenzhenUsage = (typeof SHENZHEN_USAGES)[number];

export const PERIOD_DAYS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];
