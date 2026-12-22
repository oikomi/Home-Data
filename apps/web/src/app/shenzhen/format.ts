const SQUARE_METERS_PER_WAN = 10_000;
/** 达到 10 万㎡ 才用“万”，单日面积保留完整数字。 */
const WAN_DISPLAY_THRESHOLD = 100_000;

const integerFormat = new Intl.NumberFormat("zh-CN", {
	maximumFractionDigits: 0,
});
const decimalFormat = new Intl.NumberFormat("zh-CN", {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
});
const percentFormat = new Intl.NumberFormat("zh-CN", {
	style: "percent",
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
});
const dayFormat = new Intl.DateTimeFormat("zh-CN", {
	month: "long",
	day: "numeric",
	timeZone: "UTC",
});
const weekdayFormat = new Intl.DateTimeFormat("zh-CN", {
	weekday: "short",
	timeZone: "UTC",
});
const fullDateFormat = new Intl.DateTimeFormat("zh-CN", {
	dateStyle: "long",
	timeZone: "UTC",
});

export const formatCount = (count: number): string =>
	integerFormat.format(count);

/** 日均不足 10 套时取整误差太明显，保留一位小数。 */
export const formatAverageCount = (count: number): string =>
	(count < 10 ? decimalFormat : integerFormat).format(count);

export const formatPercent = (ratio: number): string =>
	percentFormat.format(ratio);

export const formatArea = (squareMeters: number): string =>
	squareMeters >= WAN_DISPLAY_THRESHOLD
		? `${decimalFormat.format(squareMeters / SQUARE_METERS_PER_WAN)} 万㎡`
		: `${integerFormat.format(squareMeters)} ㎡`;

export const formatAverageArea = (area: number, count: number): string =>
	count === 0 ? "—" : `${decimalFormat.format(area / count)} ㎡`;

export const formatDay = (date: string): string =>
	dayFormat.format(new Date(date));

export const formatDayWithWeekday = (date: string): string =>
	`${dayFormat.format(new Date(date))} ${weekdayFormat.format(new Date(date))}`;

export const formatFullDate = (date: string): string =>
	fullDateFormat.format(new Date(date));
