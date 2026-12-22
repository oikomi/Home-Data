// biome-ignore-all lint/performance/noJsxPropsBind: 项目启用了 React Compiler，会自动缓存这些函数
"use client";

import type { DailyPoint } from "@Home-Data/market/shenzhen/overview";
import { cn } from "@Home-Data/ui/lib/utils";
import type { PointerEvent } from "react";
import { useState } from "react";

import {
	formatArea,
	formatCount,
	formatDay,
	formatDayWithWeekday,
} from "./format";

const TARGET_TICKS = 4;
const NICE_STEPS = [1, 2, 5, 10];

const getTickStep = (max: number): number => {
	const roughStep = Math.max(max / TARGET_TICKS, 1);
	const magnitude = 10 ** Math.floor(Math.log10(roughStep));
	const multiplier =
		NICE_STEPS.find((step) => step * magnitude >= roughStep) ?? 10;
	return multiplier * magnitude;
};

const describePoint = ({ date, dealCount, dealArea }: DailyPoint): string => {
	const day = formatDayWithWeekday(date);
	if (dealCount === null || dealArea === null) {
		return `${day}，官方未发布`;
	}
	return `${day}，${formatCount(dealCount)} 套，${formatArea(dealArea)}`;
};

export function DailyChart({ points }: { points: DailyPoint[] }) {
	const [activeIndex, setActiveIndex] = useState<number | null>(null);

	const lastIndex = points.length - 1;
	const shownIndex = activeIndex ?? lastIndex;
	const shownPoint = points[shownIndex];
	const [firstPoint] = points;
	const lastPoint = points[lastIndex];
	if (!(shownPoint && firstPoint && lastPoint)) {
		return null;
	}

	const maxCount = Math.max(...points.map((point) => point.dealCount ?? 0));
	const tickStep = getTickStep(maxCount);
	const tickCount = Math.max(Math.ceil(maxCount / tickStep), 1);
	const axisMax = tickStep * tickCount;
	const ticks = Array.from(
		{ length: tickCount + 1 },
		(_, index) => index * tickStep
	);

	const selectFromPointer = (event: PointerEvent<HTMLInputElement>) => {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const position = (event.clientX - left) / width;
		const index = Math.floor(position * points.length);
		setActiveIndex(Math.min(Math.max(index, 0), lastIndex));
	};

	return (
		<div>
			<p className="text-muted-foreground mb-3 text-sm">
				{describePoint(shownPoint)}
			</p>
			<div className="flex gap-2">
				<div aria-hidden className="relative h-48 w-9 shrink-0">
					{ticks.map((tick) => (
						<span
							className="text-muted-foreground absolute right-0 translate-y-1/2 text-xs leading-none tabular-nums"
							key={tick}
							style={{ bottom: `${(tick / axisMax) * 100}%` }}
						>
							{formatCount(tick)}
						</span>
					))}
				</div>
				<div className="min-w-0 flex-1">
					<div className="relative h-48">
						{ticks.map((tick) => (
							<div
								className="border-border absolute inset-x-0 border-t"
								key={tick}
								style={{ bottom: `${(tick / axisMax) * 100}%` }}
							/>
						))}
						<div className="absolute inset-0 flex items-end">
							{points.map((point, index) => (
								<div
									className="flex h-full flex-1 items-end justify-center px-[0.5px] sm:px-px"
									key={point.date}
								>
									<div
										className={cn(
											"bg-chart-2 w-full max-w-6 rounded-t-[3px]",
											index === activeIndex && "bg-chart-4 dark:bg-chart-1"
										)}
										style={{
											height: `${((point.dealCount ?? 0) / axisMax) * 100}%`,
										}}
									/>
								</div>
							))}
						</div>
						<input
							aria-label="选择日期，查看当天成交"
							aria-valuetext={describePoint(shownPoint)}
							className="peer absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
							max={lastIndex}
							min={0}
							onBlur={() => setActiveIndex(null)}
							onChange={(event) => setActiveIndex(Number(event.target.value))}
							onPointerDown={selectFromPointer}
							onPointerLeave={() => setActiveIndex(null)}
							onPointerMove={selectFromPointer}
							type="range"
							value={shownIndex}
						/>
						<div className="peer-focus-visible:ring-ring pointer-events-none absolute -inset-1 peer-focus-visible:ring-2" />
					</div>
					<div
						aria-hidden
						className="text-muted-foreground mt-2 flex justify-between text-xs"
					>
						<span>{formatDay(firstPoint.date)}</span>
						<span>{formatDay(lastPoint.date)}</span>
					</div>
				</div>
			</div>
		</div>
	);
}
