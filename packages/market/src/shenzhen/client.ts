import { z } from "zod";

import { SHENZHEN_SOURCE } from "./constants";

/** 接口文档规定每页最多 10000 条。 */
const MAX_ROWS_PER_PAGE = 10_000;
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;
const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;
const ERROR_BODY_PREVIEW_LENGTH = 200;

/**
 * 无效行超过这个比例就中止同步。
 * 零星的脏数据可以跳过；大面积无效多半是接口改版，写进去会得到残缺的统计。
 */
const MAX_INVALID_RATIO = 0.01;

// 不用 z.coerce.number()：它会把 null 和空字符串变成 0，等于凭空造出“零成交”。
const numericValue = z.union([
	z.number(),
	z
		.string()
		.trim()
		.regex(/^\d+(?:\.\d+)?$/u)
		.transform(Number),
]);

const officialRecordSchema = z
	.object({
		ID: z.union([z.string().min(1), z.number()]).transform(String),
		TJ_DATE: z
			.string()
			.trim()
			.regex(/^\d{4}-\d{2}-\d{2}(?:[ T].*)?$/u)
			.transform((value) => value.slice(0, "yyyy-mm-dd".length)),
		CJ_NUM: numericValue.pipe(z.number().int().nonnegative()),
		CJ_AREA: numericValue.pipe(z.number().nonnegative()),
		HOUSE_USAGE2: z.string().trim().min(1),
		ZONE: z.string().trim().min(1),
	})
	.transform((record) => ({
		sourceRecordId: record.ID,
		dealDate: record.TJ_DATE,
		district: record.ZONE,
		usage: record.HOUSE_USAGE2,
		dealCount: record.CJ_NUM,
		dealArea: record.CJ_AREA,
	}));

export type ShenzhenDeal = z.output<typeof officialRecordSchema>;

const pageSchema = z.object({ data: z.array(z.unknown()) });

export interface FetchShenzhenDealsOptions {
	appKey: string;
	fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
	/** 按平台的入库日期筛选，不是成交日期。省略则读取全部历史。 */
	ingestedBetween?: { from: string; to: string };
	pageDelayMs?: number;
	retryDelayMs?: number;
	rowsPerPage?: number;
}

export interface FetchShenzhenDealsResult {
	invalid: string[];
	records: ShenzhenDeal[];
}

const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

const toCompactDate = (date: string): string => date.replaceAll("-", "");

/** 接口要求把 appKey 放在网址里，所以任何错误信息都要先去掉它。 */
const redact = (text: string, appKey: string): string =>
	text.replaceAll(appKey, "[appKey]");

const describeError = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

const isRetryableStatus = (status: number): boolean =>
	status === TOO_MANY_REQUESTS || status >= FIRST_SERVER_ERROR;

type Attempt =
	| { ok: true; body: string }
	| { ok: false; reason: string; retryable: boolean };

const attemptRequest = async (
	url: string,
	fetchImpl: NonNullable<FetchShenzhenDealsOptions["fetchImpl"]>
): Promise<Attempt> => {
	try {
		const response = await fetchImpl(url, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		const body = await response.text();
		if (response.ok) {
			return { ok: true, body };
		}
		return {
			ok: false,
			reason: `HTTP ${response.status} ${body.slice(0, ERROR_BODY_PREVIEW_LENGTH)}`,
			retryable: isRetryableStatus(response.status),
		};
	} catch (error) {
		return { ok: false, reason: describeError(error), retryable: true };
	}
};

const requestPage = async (
	url: string,
	options: FetchShenzhenDealsOptions
): Promise<string> => {
	const { appKey, fetchImpl = fetch, retryDelayMs = 2000 } = options;
	let reason = "";
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: 重试必须等上一次失败后再进行
		const result = await attemptRequest(url, fetchImpl);
		if (result.ok) {
			return result.body;
		}
		({ reason } = result);
		if (!result.retryable) {
			break;
		}
		if (attempt < MAX_ATTEMPTS) {
			await sleep(retryDelayMs * attempt);
		}
	}
	// 不附带 cause：原始错误对象里可能有带 appKey 的完整网址。
	throw new Error(`深圳开放平台请求失败：${redact(reason, appKey)}`);
};

const parsePage = (body: string, appKey: string): unknown[] => {
	const preview = redact(body.slice(0, ERROR_BODY_PREVIEW_LENGTH), appKey);
	let json: unknown;
	try {
		json = JSON.parse(body);
	} catch {
		// biome-ignore lint/style/useErrorCause: 原始错误可能引用响应内容，会绕过 appKey 的遮盖
		throw new Error(`深圳开放平台返回的不是 JSON：${preview}`);
	}
	const page = pageSchema.safeParse(json);
	if (!page.success) {
		throw new Error(`深圳开放平台的响应里没有 data 列表：${preview}`);
	}
	return page.data.data;
};

const buildUrl = (
	page: number,
	rows: number,
	{ appKey, ingestedBetween }: FetchShenzhenDealsOptions
): string => {
	const url = new URL(SHENZHEN_SOURCE.apiUrl);
	url.searchParams.set("appKey", appKey);
	url.searchParams.set("page", String(page));
	url.searchParams.set("rows", String(rows));
	if (ingestedBetween) {
		url.searchParams.set("startDate", toCompactDate(ingestedBetween.from));
		url.searchParams.set("endDate", toCompactDate(ingestedBetween.to));
	}
	return url.toString();
};

const describeInvalid = (raw: unknown, error: z.ZodError): string => {
	const fields = error.issues.map((issue) => issue.path.join(".")).join(", ");
	return `${fields}: ${JSON.stringify(raw)}`;
};

export const fetchShenzhenDeals = async (
	options: FetchShenzhenDealsOptions
): Promise<FetchShenzhenDealsResult> => {
	const {
		appKey,
		pageDelayMs = 500,
		rowsPerPage = MAX_ROWS_PER_PAGE,
	} = options;
	const records: ShenzhenDeal[] = [];
	const invalid: string[] = [];

	for (let page = 1; ; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: 要读完当前页才知道有没有下一页，也避免并发请求给平台加压
		const body = await requestPage(
			buildUrl(page, rowsPerPage, options),
			options
		);
		const rows = parsePage(body, appKey);
		for (const raw of rows) {
			const parsed = officialRecordSchema.safeParse(raw);
			if (parsed.success) {
				records.push(parsed.data);
			} else {
				invalid.push(describeInvalid(raw, parsed.error));
			}
		}
		if (rows.length < rowsPerPage) {
			break;
		}
		await sleep(pageDelayMs);
	}

	const received = records.length + invalid.length;
	if (invalid.length > received * MAX_INVALID_RATIO) {
		throw new Error(
			`${received} 行里有 ${invalid.length} 行无效，已中止。首个问题：${invalid[0]}`
		);
	}
	return { records, invalid };
};
