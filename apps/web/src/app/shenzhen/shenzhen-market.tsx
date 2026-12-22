// biome-ignore-all lint/performance/noJsxPropsBind: 项目启用了 React Compiler，会自动缓存这些函数
"use client";

import type {
	PeriodDays,
	ShenzhenUsage,
} from "@Home-Data/market/shenzhen/constants";
import {
	PERIOD_DAYS,
	SHENZHEN_SOURCE,
	SHENZHEN_USAGES,
} from "@Home-Data/market/shenzhen/constants";
import type { ShenzhenOverview } from "@Home-Data/market/shenzhen/overview";
import { Button } from "@Home-Data/ui/components/button";
import { Skeleton } from "@Home-Data/ui/components/skeleton";
import { cn } from "@Home-Data/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useTRPC } from "@/utils/trpc";

import { DailyChart } from "./daily-chart";
import {
	formatArea,
	formatAverageArea,
	formatAverageCount,
	formatCount,
	formatFullDate,
	formatPercent,
} from "./format";
import { DailyTable, DistrictTable } from "./market-tables";

interface OptionGroupProps<T extends number | string> {
	getLabel: (option: T) => string;
	label: string;
	onSelect: (option: T) => void;
	options: readonly T[];
	selected: T;
}

function OptionGroup<T extends number | string>({
	getLabel,
	label,
	onSelect,
	options,
	selected,
}: OptionGroupProps<T>) {
	return (
		<fieldset className="flex flex-wrap gap-1">
			<legend className="sr-only">{label}</legend>
			{options.map((option) => (
				<Button
					aria-pressed={option === selected}
					key={option}
					onClick={() => onSelect(option)}
					variant={option === selected ? "default" : "outline"}
				>
					{getLabel(option)}
				</Button>
			))}
		</fieldset>
	);
}

const describeChange = (change: number | null, days: number): string => {
	if (change === null) {
		return `前 ${days} 天的数据不足，暂不比较`;
	}
	if (change === 0) {
		return `日均与前 ${days} 天持平`;
	}
	const direction = change > 0 ? "多" : "少";
	return `日均比前 ${days} 天${direction} ${formatPercent(Math.abs(change))}`;
};

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="mt-1 text-xl font-semibold">{value}</dd>
		</div>
	);
}

function OverviewContent({ overview }: { overview: ShenzhenOverview }) {
	const { averagePerDay, daily, districts, publishedDays, total } = overview;
	const days = daily.length;
	const missingDays = days - publishedDays;

	return (
		<div className="grid gap-10">
			<section>
				<p className="text-muted-foreground text-sm">近 {days} 天成交</p>
				<p className="mt-1 text-5xl font-semibold">
					{formatCount(total.dealCount)}
					<span className="ml-2 text-lg font-normal">套</span>
				</p>
				<p className="mt-2 text-sm">
					{describeChange(overview.changeFromPrevious, days)}
				</p>
				<dl className="mt-6 flex flex-wrap gap-x-12 gap-y-4">
					<Stat
						label="日均成交"
						value={
							averagePerDay === null
								? "—"
								: `${formatAverageCount(averagePerDay)} 套`
						}
					/>
					<Stat label="成交面积" value={formatArea(total.dealArea)} />
					<Stat
						label="套均面积"
						value={formatAverageArea(total.dealArea, total.dealCount)}
					/>
				</dl>
			</section>

			<section>
				<h2 className="mb-1 text-lg font-medium">每日成交套数</h2>
				<DailyChart key={`${overview.period.to}-${days}`} points={daily} />
				{missingDays > 0 && (
					<p className="text-muted-foreground mt-3 text-sm">
						有 {missingDays} 天官方没有发布，图上留空，也不计入日均。
					</p>
				)}
				<details className="mt-4 text-sm">
					<summary className="cursor-pointer">用表格查看每日数据</summary>
					<div className="mt-2 max-h-80 overflow-y-auto">
						<DailyTable points={daily} />
					</div>
				</details>
			</section>

			<section>
				<h2 className="mb-3 text-lg font-medium">各区成交</h2>
				{districts.length > 0 ? (
					<DistrictTable districts={districts} />
				) : (
					<p className="text-muted-foreground text-sm">
						这段时间各区都没有这类成交。
					</p>
				)}
			</section>
		</div>
	);
}

export function ShenzhenMarket() {
	const [days, setDays] = useState<PeriodDays>(30);
	const [usage, setUsage] = useState<ShenzhenUsage>("住宅");
	const trpc = useTRPC();
	const overview = useQuery(
		trpc.shenzhen.overview.queryOptions(
			{ days, usage },
			{ placeholderData: keepPreviousData }
		)
	);

	const renderContent = () => {
		if (overview.status === "pending") {
			return (
				<div aria-busy="true" className="grid gap-10">
					<Skeleton className="h-44" />
					<Skeleton className="h-64" />
					<Skeleton className="h-80" />
				</div>
			);
		}
		if (overview.status === "error") {
			return (
				<div className="grid justify-items-start gap-3">
					<p>成交数据加载失败，请重试。</p>
					<Button onClick={() => overview.refetch()} variant="outline">
						重试
					</Button>
				</div>
			);
		}
		if (overview.data === null) {
			return <p>还没有深圳的成交数据，同步后会显示在这里。</p>;
		}
		return (
			<div className={cn({ "opacity-60": overview.isPlaceholderData })}>
				<OverviewContent overview={overview.data} />
			</div>
		);
	};

	return (
		<main
			className="container mx-auto max-w-3xl px-4 py-8 text-base"
			lang="zh-CN"
		>
			<h1 className="text-2xl font-semibold">深圳二手房成交量</h1>
			<p className="text-muted-foreground mt-2 text-sm">
				{overview.data
					? `数据截至 ${formatFullDate(overview.data.period.to)}，不含价格`
					: "官方按日发布，不含价格"}
			</p>
			<div className="my-6 flex flex-wrap gap-x-6 gap-y-3">
				<OptionGroup
					getLabel={(option) => `近 ${option} 天`}
					label="时间范围"
					onSelect={setDays}
					options={PERIOD_DAYS}
					selected={days}
				/>
				<OptionGroup
					getLabel={(option) => option}
					label="房屋用途"
					onSelect={setUsage}
					options={SHENZHEN_USAGES}
					selected={usage}
				/>
			</div>
			{renderContent()}
			<footer className="text-muted-foreground mt-10 border-t pt-4 text-sm leading-relaxed">
				数据来源：{SHENZHEN_SOURCE.name}的
				<a
					className="underline underline-offset-4"
					href={SHENZHEN_SOURCE.datasetUrl}
					rel="noopener noreferrer"
					target="_blank"
				>
					{SHENZHEN_SOURCE.dataset}
				</a>
				，由{SHENZHEN_SOURCE.publisher}
				提供。平台没有说明成交是按网签还是按过户统计。日均、占比和变化幅度由本站计算。
			</footer>
		</main>
	);
}
