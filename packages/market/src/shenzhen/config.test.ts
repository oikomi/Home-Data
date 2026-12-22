import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { inspect } from "node:util";

import { readShenzhenConfig } from "./config";

const FAKE_KEY = "fake0000fake0000fake0000fake0000";

let directory = "";

const writeConfig = async (name: string, content: string): Promise<URL> => {
	const path = join(directory, name);
	await writeFile(path, content);
	return pathToFileURL(path);
};

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), "shenzhen-config-"));
});

afterAll(async () => {
	await rm(directory, { recursive: true });
});

describe("readShenzhenConfig", () => {
	it("读取 appKey，并去掉粘贴时带上的空白", async () => {
		const file = await writeConfig(
			"valid.json",
			JSON.stringify({ appKey: ` ${FAKE_KEY}\n` })
		);
		expect(await readShenzhenConfig(file)).toEqual({ appKey: FAKE_KEY });
	});

	it("文件不存在时说明缺的是哪个文件", async () => {
		const file = pathToFileURL(join(directory, "missing.json"));
		await expect(readShenzhenConfig(file)).rejects.toThrow(
			"config/shenzhen.json"
		);
	});

	it("appKey 为空时提示填写", async () => {
		const file = await writeConfig("empty.json", '{ "appKey": "" }');
		await expect(readShenzhenConfig(file)).rejects.toThrow("没有填写");
	});

	it("JSON 写错时，报错里不带出 appKey", async () => {
		const file = await writeConfig("broken.json", `{ "appKey": ${FAKE_KEY} }`);
		const error: unknown = await readShenzhenConfig(file).catch(
			(reason: unknown) => reason
		);
		expect(error).toBeInstanceOf(Error);
		expect(String(error)).toContain("不是有效的 JSON");
		expect(inspect(error)).not.toContain(FAKE_KEY);
	});
});
