import { describe, expect, it } from "bun:test";
import { inspect } from "bun";

import { fetchShenzhenDeals } from "./client";

const APP_KEY = "test-app-key-0123456789";

// 虚构数据，只沿用接口的字段结构。
const record = (overrides: Record<string, unknown> = {}) => ({
	ID: "100",
	TJ_DATE: "2030-01-02",
	CJ_NUM: 3,
	CJ_AREA: 270.5,
	HOUSE_USAGE2: "住宅",
	ZONE: "南山",
	...overrides,
});

type Responder = (url: URL, callIndex: number) => Response;

const createFetch = (respond: Responder) => {
	const urls: URL[] = [];
	const fetchImpl = (input: string | URL | Request) => {
		const url = new URL(String(input));
		urls.push(url);
		return Promise.resolve(respond(url, urls.length - 1));
	};
	return { fetchImpl, urls };
};

const baseOptions = { appKey: APP_KEY, pageDelayMs: 0, retryDelayMs: 0 };

describe("fetchShenzhenDeals", () => {
	it("把官方字段转换成内部结构", async () => {
		const { fetchImpl } = createFetch(() =>
			Response.json({ data: [record()] })
		);

		const result = await fetchShenzhenDeals({ ...baseOptions, fetchImpl });

		expect(result.invalid).toEqual([]);
		expect(result.records).toEqual([
			{
				sourceRecordId: "100",
				dealDate: "2030-01-02",
				dealCount: 3,
				dealArea: 270.5,
				usage: "住宅",
				district: "南山",
			},
		]);
	});

	it("接受字符串形式的数字和带时间的日期", async () => {
		const { fetchImpl } = createFetch(() =>
			Response.json({
				data: [
					record({
						ID: 7,
						TJ_DATE: "2030-01-02 00:00:00",
						CJ_NUM: "4",
						CJ_AREA: "300.25",
					}),
				],
			})
		);

		const { records } = await fetchShenzhenDeals({ ...baseOptions, fetchImpl });

		expect(records[0]).toMatchObject({
			sourceRecordId: "7",
			dealDate: "2030-01-02",
			dealCount: 4,
			dealArea: 300.25,
		});
	});

	it("逐页读取，直到某页不满", async () => {
		const { fetchImpl, urls } = createFetch((_url, index) =>
			Response.json({
				data:
					index < 2
						? [record({ ID: `${index}a` }), record({ ID: `${index}b` })]
						: [record({ ID: "last" })],
			})
		);

		const { records } = await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl,
			rowsPerPage: 2,
		});

		expect(records).toHaveLength(5);
		expect(urls.map((url) => url.searchParams.get("page"))).toEqual([
			"1",
			"2",
			"3",
		]);
	});

	it("按入库日期筛选时使用 yyyymmdd 格式", async () => {
		const { fetchImpl, urls } = createFetch(() => Response.json({ data: [] }));

		await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl,
			ingestedBetween: { from: "2030-01-02", to: "2030-01-09" },
		});

		expect(urls[0]?.searchParams.get("startDate")).toBe("20300102");
		expect(urls[0]?.searchParams.get("endDate")).toBe("20300109");
	});

	it("空值不会被当成 0，而是记为无效行", async () => {
		const valid = Array.from({ length: 200 }, (_, index) =>
			record({ ID: String(index) })
		);
		const { fetchImpl } = createFetch(() =>
			Response.json({ data: [...valid, record({ ID: "bad", CJ_NUM: null })] })
		);

		const { records, invalid } = await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl,
		});

		expect(records).toHaveLength(200);
		expect(invalid).toHaveLength(1);
		expect(invalid[0]).toContain("CJ_NUM");
	});

	it("无效行过多时中止，避免接口改版后写入残缺数据", async () => {
		const { fetchImpl } = createFetch(() =>
			Response.json({ data: [record(), record({ TJ_DATE: "去年" })] })
		);

		await expect(
			fetchShenzhenDeals({ ...baseOptions, fetchImpl })
		).rejects.toThrow("无效");
	});

	it("响应里没有 data 时报错，且不泄露 appKey", async () => {
		const { fetchImpl } = createFetch(() =>
			Response.json({ message: `invalid key ${APP_KEY}` })
		);

		const error = await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl,
		}).catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(Error);
		expect(String(error)).toContain("invalid key");
		expect(String(error)).not.toContain(APP_KEY);
	});

	it("网络错误的提示里不泄露 appKey", async () => {
		const fetchImpl = (input: string | URL | Request) =>
			Promise.reject(new Error(`cannot reach ${String(input)}`));

		const error = await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl,
		}).catch((caught: unknown) => caught);

		expect(String(error)).toContain("cannot reach");
		expect(String(error)).not.toContain(APP_KEY);
		expect(inspect(error)).not.toContain(APP_KEY);
	});

	it("遇到 5xx 会重试，遇到 4xx 立即失败", async () => {
		const flaky = createFetch((_url, index) =>
			index === 0
				? new Response("busy", { status: 503 })
				: Response.json({ data: [record()] })
		);
		const { records } = await fetchShenzhenDeals({
			...baseOptions,
			fetchImpl: flaky.fetchImpl,
		});
		expect(records).toHaveLength(1);
		expect(flaky.urls).toHaveLength(2);

		const denied = createFetch(() => new Response("denied", { status: 403 }));
		await expect(
			fetchShenzhenDeals({ ...baseOptions, fetchImpl: denied.fetchImpl })
		).rejects.toThrow("403");
		expect(denied.urls).toHaveLength(1);
	});
});
