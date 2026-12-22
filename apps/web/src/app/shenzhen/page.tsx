import type { Metadata } from "next";

import { ShenzhenMarket } from "./shenzhen-market";

export const metadata: Metadata = {
	title: "深圳二手房成交量 | Home-Data",
	description: "深圳全市和各区的二手房每日成交套数与面积，来自政府开放数据。",
};

export default function ShenzhenPage() {
	return <ShenzhenMarket />;
}
