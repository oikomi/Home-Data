const MS_PER_DAY = 86_400_000;

const shanghaiDate = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Shanghai",
});

export const todayInShanghai = (): string => shanghaiDate.format(new Date());

export const addDays = (date: string, days: number): string =>
	new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY)
		.toISOString()
		.slice(0, "yyyy-mm-dd".length);
