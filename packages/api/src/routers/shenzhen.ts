import {
	PERIOD_DAYS,
	SHENZHEN_USAGES,
} from "@Home-Data/market/shenzhen/constants";
import { getShenzhenOverview } from "@Home-Data/market/shenzhen/overview";
import { z } from "zod";

import { publicProcedure, router } from "../index";

/**
 * 只返回页面展示所需的汇总，不提供逐行明细：
 * 深圳开放平台的条款禁止转让原始数据。
 */
export const shenzhenRouter = router({
	overview: publicProcedure
		.input(
			z.object({
				days: z.literal(PERIOD_DAYS),
				usage: z.enum(SHENZHEN_USAGES),
			})
		)
		.query(({ ctx, input }) => getShenzhenOverview(ctx.db, input)),
});
