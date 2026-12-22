import type {
	DailyPoint,
	DistrictTotal,
} from "@Home-Data/market/shenzhen/overview";

import {
	formatArea,
	formatAverageArea,
	formatCount,
	formatDayWithWeekday,
	formatPercent,
} from "./format";

const NUMBER_CELL = "py-2 pl-4 text-right tabular-nums";

export function DistrictTable({ districts }: { districts: DistrictTotal[] }) {
	const maxCount = Math.max(...districts.map((item) => item.dealCount));

	return (
		<table className="w-full text-sm">
			<thead className="text-muted-foreground text-xs">
				<tr className="border-b">
					<th className="py-2 text-left font-normal" scope="col">
						区
					</th>
					<th className="w-full" scope="col">
						<span className="sr-only">相对大小</span>
					</th>
					<th className={`${NUMBER_CELL} font-normal`} scope="col">
						套数
					</th>
					<th className={`${NUMBER_CELL} font-normal`} scope="col">
						占比
					</th>
					<th
						className={`${NUMBER_CELL} hidden font-normal whitespace-nowrap sm:table-cell`}
						scope="col"
					>
						套均面积
					</th>
				</tr>
			</thead>
			<tbody>
				{districts.map(({ dealArea, dealCount, district, share }) => (
					<tr className="border-b last:border-b-0" key={district}>
						<th
							className="py-2 text-left font-medium whitespace-nowrap"
							scope="row"
						>
							{district}
						</th>
						<td className="py-2 pl-4">
							<div
								className="bg-chart-2 h-3 rounded-r-[4px]"
								style={{ width: `${(dealCount / maxCount) * 100}%` }}
							/>
						</td>
						<td className={NUMBER_CELL}>{formatCount(dealCount)}</td>
						<td className={NUMBER_CELL}>{formatPercent(share)}</td>
						<td
							className={`${NUMBER_CELL} hidden whitespace-nowrap sm:table-cell`}
						>
							{formatAverageArea(dealArea, dealCount)}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

export function DailyTable({ points }: { points: DailyPoint[] }) {
	return (
		<table className="w-full text-sm">
			<thead className="text-muted-foreground text-xs">
				<tr className="border-b">
					<th className="py-2 text-left font-normal" scope="col">
						日期
					</th>
					<th className={`${NUMBER_CELL} font-normal`} scope="col">
						套数
					</th>
					<th className={`${NUMBER_CELL} font-normal`} scope="col">
						面积
					</th>
				</tr>
			</thead>
			<tbody>
				{points.toReversed().map(({ date, dealArea, dealCount }) => (
					<tr className="border-b last:border-b-0" key={date}>
						<th className="py-2 text-left font-normal" scope="row">
							{formatDayWithWeekday(date)}
						</th>
						<td className={NUMBER_CELL}>
							{dealCount === null ? "未发布" : formatCount(dealCount)}
						</td>
						<td className={NUMBER_CELL}>
							{dealArea === null ? "—" : formatArea(dealArea)}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}
