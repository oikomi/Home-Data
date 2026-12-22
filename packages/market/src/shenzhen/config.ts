import { readFile } from "node:fs/promises";

import { z } from "zod";

const CONFIG_NAME = "packages/market/config/shenzhen.json";
const CONFIG_URL = new URL("../../config/shenzhen.json", import.meta.url);
const MIN_APP_KEY_LENGTH = 16;

const configSchema = z.object({
	appKey: z.string().trim().min(MIN_APP_KEY_LENGTH),
});

export type ShenzhenConfig = z.infer<typeof configSchema>;

const readConfigText = async (file: URL): Promise<string> => {
	try {
		return await readFile(file, "utf8");
	} catch (error) {
		throw new Error(`读不到 ${CONFIG_NAME}`, { cause: error });
	}
};

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		// biome-ignore lint/style/useErrorCause: 解析器的报错会引用出错位置的原文，可能带出 appKey
		throw new Error(`${CONFIG_NAME} 不是有效的 JSON`);
	}
};

/** appKey 只从配置文件读取，不使用环境变量；该文件随代码提交。 */
export const readShenzhenConfig = async (
	file: URL = CONFIG_URL
): Promise<ShenzhenConfig> => {
	const parsed = configSchema.safeParse(parseJson(await readConfigText(file)));
	if (!parsed.success) {
		throw new Error(
			`${CONFIG_NAME} 里的 appKey 没有填写或不完整，请在深圳市政府数据开放平台的个人中心查看`
		);
	}
	return parsed.data;
};
