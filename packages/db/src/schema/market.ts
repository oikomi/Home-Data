import {
	date,
	integer,
	numeric,
	pgTable,
	primaryKey,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

/**
 * 官方按日发布的房屋成交统计，每行是一个“日期 + 区 + 用途”的合计。
 *
 * 原始数据里混有汇总行（区为“全市”、用途为“全部”），这里原样保留，
 * 所以求和前必须先固定区和用途，否则会重复计算。
 */
export const housingDealDaily = pgTable(
	"housing_deal_daily",
	{
		sourceId: text("source_id").notNull(),
		dealDate: date("deal_date", { mode: "string" }).notNull(),
		district: text("district").notNull(),
		usage: text("usage").notNull(),
		dealCount: integer("deal_count").notNull(),
		/** 单位：平方米 */
		dealArea: numeric("deal_area", {
			precision: 14,
			scale: 2,
			mode: "number",
		}).notNull(),
		sourceRecordId: text("source_record_id").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at").defaultNow().notNull(),
	},
	(table) => [
		// 用业务键而不是官方序号：官方重新入库会换序号，但不应产生重复行。
		primaryKey({
			columns: [table.sourceId, table.dealDate, table.district, table.usage],
		}),
	]
);
