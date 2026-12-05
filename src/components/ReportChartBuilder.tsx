"use client";

import { useState, useMemo } from "react";
import { BarChart3, LineChart, PieChart, AlignLeft } from "lucide-react";
import type { ReportAnalyticsResult } from "@/lib/services/ReportService";

type GraphType = "bar" | "line" | "donut" | "horizontal";
type DataDimension = "daily" | "category" | "items" | "payment" | "customers";
type MetricType = "revenue" | "count";

interface ChartPoint {
    label: string;
    value: number;
    secondaryLabel: string;
    color: string;
}

const PALETTE = [
    "#2563eb", // blue-600
    "#10b981", // emerald-500
    "#f97316", // orange-500
    "#8b5cf6", // violet-500
    "#ec4899", // pink-500
    "#06b6d4", // cyan-500
    "#eab308", // yellow-500
    "#6366f1", // indigo-500
    "#14b8a6", // teal-500
    "#f43f5e", // rose-500
];

export default function ReportChartBuilder({ report }: { report: ReportAnalyticsResult }) {
    const [graphType, setGraphType] = useState<GraphType>("bar");
    const [dimension, setDimension] = useState<DataDimension>("category");
    const [metric, setMetric] = useState<MetricType>("revenue");
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

    const metricLabel = useMemo(() => {
        if (metric === "revenue") return "Revenue (₹)";
        if (dimension === "items" || dimension === "category") return "Quantity Sold";
        return "Bills Count";
    }, [metric, dimension]);

    const formatVal = (val: number) =>
        metric === "revenue"
            ? `₹${val.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
            : val.toLocaleString("en-IN");

    const points: ChartPoint[] = useMemo(() => {
        if (dimension === "daily") {
            return report.dailyTrend.map((d, i) => ({
                label: d.label,
                value: metric === "revenue" ? d.revenue : d.billCount,
                secondaryLabel: `${d.billCount} bills · ${d.itemsSold} items`,
                color: PALETTE[i % PALETTE.length],
            }));
        }
        if (dimension === "category") {
            return report.categoryBreakdown.map((c, i) => ({
                label: c.category,
                value: metric === "revenue" ? c.revenue : c.quantitySold,
                secondaryLabel: `${c.quantitySold} qty · ${c.billCount} bills`,
                color: c.color || PALETTE[i % PALETTE.length],
            }));
        }
        if (dimension === "items") {
            return report.itemBreakdown.slice(0, 12).map((it, i) => ({
                label: it.name,
                value: metric === "revenue" ? it.revenue : it.quantitySold,
                secondaryLabel: `${it.category} · ${it.quantitySold} qty`,
                color: it.categoryColor || PALETTE[i % PALETTE.length],
            }));
        }
        if (dimension === "payment") {
            return report.paymentBreakdown.map((p) => ({
                label: p.paymentType,
                value: metric === "revenue" ? p.revenue : p.billCount,
                secondaryLabel: `${p.billCount} bills (${p.sharePercent}%)`,
                color:
                    p.paymentType === "Cash"
                        ? "#10b981"
                        : p.paymentType === "UPI"
                        ? "#8b5cf6"
                        : "#2563eb",
            }));
        }
        return report.topCustomers.slice(0, 10).map((c, i) => ({
            label: c.name,
            value: metric === "revenue" ? c.totalSpent : c.billCount,
            secondaryLabel: `${c.billCount} bills · ${c.phoneNumber}`,
            color: PALETTE[i % PALETTE.length],
        }));
    }, [report, dimension, metric]);

    const totalValue = useMemo(() => points.reduce((s, p) => s + p.value, 0), [points]);
    const maxValue = useMemo(() => Math.max(...points.map((p) => p.value), 1), [points]);

    // Donut slices (cap at 8 + "Others" so pie/donut never clutters)
    const donutSlices = useMemo(() => {
        if (points.length <= 8) return points;
        const top = points.slice(0, 7);
        const restVal = points.slice(7).reduce((s, p) => s + p.value, 0);
        return [
            ...top,
            {
                label: "Others",
                value: restVal,
                secondaryLabel: `${points.length - 7} more`,
                color: "#94a3b8",
            },
        ];
    }, [points]);

    return (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
            {/* Header & User Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <BarChart3 size={18} className="text-blue-600" />
                        Interactive Graphical Report
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Choose your graph type, data breakdown, and metric — updates live with your active filters.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Data Dimension Selector */}
                    <select
                        value={dimension}
                        onChange={(e) => {
                            setHoveredIdx(null);
                            setDimension(e.target.value as DataDimension);
                        }}
                        aria-label="Chart data source"
                        className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="category">Data: By Category</option>
                        <option value="items">Data: Top Items</option>
                        <option value="daily">Data: Daily Trend</option>
                        <option value="payment">Data: Payment Mode</option>
                        <option value="customers">Data: Top Customers</option>
                    </select>

                    {/* Metric Selector */}
                    <select
                        value={metric}
                        onChange={(e) => {
                            setHoveredIdx(null);
                            setMetric(e.target.value as MetricType);
                        }}
                        aria-label="Chart metric"
                        className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="revenue">Metric: Revenue (₹)</option>
                        <option value="count">
                            Metric: {dimension === "items" || dimension === "category" ? "Quantity Sold" : "Bills Count"}
                        </option>
                    </select>

                    {/* Graph Type Switcher */}
                    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-0.5">
                        {[
                            { id: "bar", label: "Bar", icon: BarChart3 },
                            { id: "horizontal", label: "H-Bar", icon: AlignLeft },
                            { id: "line", label: "Line", icon: LineChart },
                            { id: "donut", label: "Donut", icon: PieChart },
                        ].map((g) => {
                            const Icon = g.icon;
                            const active = graphType === g.id;
                            return (
                                <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => {
                                        setHoveredIdx(null);
                                        setGraphType(g.id as GraphType);
                                    }}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                        active
                                            ? "bg-white text-blue-600 shadow-sm"
                                            : "text-slate-600 hover:text-slate-900"
                                    }`}
                                >
                                    <Icon size={13} />
                                    <span>{g.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Chart Canvas */}
            {points.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm font-semibold text-slate-400">
                    No data available for the selected filters.
                </div>
            ) : (
                <>
                    {/* 1. VERTICAL BAR CHART */}
                    {graphType === "bar" && (
                        <div className="h-64 pt-6 flex items-end gap-2 overflow-x-auto pb-2">
                            {points.map((pt, idx) => {
                                const heightPct = Math.max(5, Math.round((pt.value / maxValue) * 100));
                                return (
                                    <div
                                        key={`${pt.label}-${idx}`}
                                        onMouseEnter={() => setHoveredIdx(idx)}
                                        onMouseLeave={() => setHoveredIdx(null)}
                                        className="flex-1 min-w-[44px] h-full flex flex-col items-center justify-end relative group"
                                    >
                                        {hoveredIdx === idx && (
                                            <div className="absolute -top-3 z-20 bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-lg pointer-events-none">
                                                <div>{pt.label}: {formatVal(pt.value)}</div>
                                                <div className="text-[10px] text-slate-300 font-medium">{pt.secondaryLabel}</div>
                                            </div>
                                        )}
                                        <span className="text-[10px] font-bold text-slate-500 mb-1 truncate max-w-full">
                                            {formatVal(pt.value)}
                                        </span>
                                        <div
                                            className="w-full max-w-[42px] rounded-t-lg transition-all cursor-pointer opacity-90 hover:opacity-100"
                                            style={{ height: `${heightPct}%`, backgroundColor: pt.color }}
                                        />
                                        <span
                                            className="text-[10px] font-semibold text-slate-600 mt-1.5 truncate max-w-[70px] text-center"
                                            title={pt.label}
                                        >
                                            {pt.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* 2. HORIZONTAL BAR CHART */}
                    {graphType === "horizontal" && (
                        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                            {points.map((pt, idx) => {
                                const widthPct = Math.max(2, Math.round((pt.value / maxValue) * 100));
                                return (
                                    <div key={`${pt.label}-${idx}`} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-bold text-slate-800 truncate max-w-[55%]" title={pt.label}>
                                                {pt.label}
                                                <span className="text-slate-400 font-medium ml-1.5">({pt.secondaryLabel})</span>
                                            </span>
                                            <span className="font-black text-slate-900">{formatVal(pt.value)}</span>
                                        </div>
                                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                                            <div
                                                className="h-full rounded-full transition-all"
                                                style={{ width: `${widthPct}%`, backgroundColor: pt.color }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* 3. LINE / AREA CHART */}
                    {graphType === "line" && (
                        <div className="w-full overflow-x-auto">
                            {(() => {
                                const w = Math.max(560, points.length * 64);
                                const h = 210;
                                const padX = 36;
                                const padY = 24;
                                const innerW = w - padX * 2;
                                const innerH = h - padY * 2;
                                const coords = points.map((pt, i) => {
                                    const x =
                                        points.length === 1
                                            ? padX + innerW / 2
                                            : padX + (i / (points.length - 1)) * innerW;
                                    const y = padY + innerH - (pt.value / maxValue) * innerH;
                                    return { x, y, pt };
                                });
                                const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
                                const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padY + innerH} L ${coords[0].x} ${padY + innerH} Z`;

                                return (
                                    <div className="relative">
                                        <svg viewBox={`0 0 ${w} ${h + 26}`} className="w-full h-60 min-w-[520px]">
                                            <defs>
                                                <linearGradient id="reportAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.25" />
                                                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                                                </linearGradient>
                                            </defs>
                                            {/* Horizontal gridlines */}
                                            {[0, 0.5, 1].map((t) => {
                                                const gy = padY + innerH * (1 - t);
                                                return (
                                                    <line
                                                        key={t}
                                                        x1={padX}
                                                        y1={gy}
                                                        x2={w - padX}
                                                        y2={gy}
                                                        stroke="#e2e8f0"
                                                        strokeDasharray="4 4"
                                                    />
                                                );
                                            })}
                                            <path d={areaPath} fill="url(#reportAreaGrad)" />
                                            <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
                                            {coords.map((c, idx) => (
                                                <g
                                                    key={`${c.pt.label}-${idx}`}
                                                    onMouseEnter={() => setHoveredIdx(idx)}
                                                    onMouseLeave={() => setHoveredIdx(null)}
                                                    className="cursor-pointer"
                                                >
                                                    <circle
                                                        cx={c.x}
                                                        cy={c.y}
                                                        r={hoveredIdx === idx ? 6 : 4}
                                                        fill={hoveredIdx === idx ? "#1d4ed8" : "#ffffff"}
                                                        stroke="#2563eb"
                                                        strokeWidth="2.5"
                                                    />
                                                    <text
                                                        x={c.x}
                                                        y={h + 14}
                                                        textAnchor="middle"
                                                        className="fill-slate-500 text-[10px] font-semibold"
                                                    >
                                                        {c.pt.label.length > 10 ? `${c.pt.label.slice(0, 9)}…` : c.pt.label}
                                                    </text>
                                                    {hoveredIdx === idx && (
                                                        <g>
                                                            <rect
                                                                x={Math.min(Math.max(c.x - 65, 4), w - 134)}
                                                                y={Math.max(c.y - 36, 2)}
                                                                width="130"
                                                                height="26"
                                                                rx="6"
                                                                fill="#0f172a"
                                                            />
                                                            <text
                                                                x={Math.min(Math.max(c.x, 69), w - 69)}
                                                                y={Math.max(c.y - 19, 19)}
                                                                textAnchor="middle"
                                                                className="fill-white text-[10px] font-bold"
                                                            >
                                                                {formatVal(c.pt.value)}
                                                            </text>
                                                        </g>
                                                    )}
                                                </g>
                                            ))}
                                        </svg>
                                    </div>
                                );
                            })()}
                        </div>
                    )}

                    {/* 4. DONUT / PIE CHART */}
                    {graphType === "donut" && (
                        <div className="flex flex-col md:flex-row items-center gap-6 py-2">
                            <div className="relative w-52 h-52 flex-shrink-0">
                                <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
                                    {(() => {
                                        const radius = 72;
                                        const circumference = 2 * Math.PI * radius;
                                        let offset = 0;
                                        const denom = totalValue > 0 ? totalValue : 1;

                                        return donutSlices.map((slice, idx) => {
                                            const frac = slice.value / denom;
                                            const dash = frac * circumference;
                                            const el = (
                                                <circle
                                                    key={`${slice.label}-${idx}`}
                                                    cx="100"
                                                    cy="100"
                                                    r={radius}
                                                    fill="transparent"
                                                    stroke={slice.color}
                                                    strokeWidth={hoveredIdx === idx ? 32 : 26}
                                                    strokeDasharray={`${dash} ${circumference}`}
                                                    strokeDashoffset={-offset}
                                                    onMouseEnter={() => setHoveredIdx(idx)}
                                                    onMouseLeave={() => setHoveredIdx(null)}
                                                    className="transition-all cursor-pointer"
                                                />
                                            );
                                            offset += dash;
                                            return el;
                                        });
                                    })()}
                                </svg>
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                        {hoveredIdx !== null && donutSlices[hoveredIdx]
                                            ? donutSlices[hoveredIdx].label
                                            : metricLabel}
                                    </span>
                                    <span className="text-base font-black text-slate-900 mt-0.5 truncate max-w-full">
                                        {hoveredIdx !== null && donutSlices[hoveredIdx]
                                            ? formatVal(donutSlices[hoveredIdx].value)
                                            : formatVal(totalValue)}
                                    </span>
                                </div>
                            </div>

                            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                                {donutSlices.map((slice, idx) => {
                                    const pct = totalValue > 0 ? ((slice.value / totalValue) * 100).toFixed(1) : "0.0";
                                    return (
                                        <div
                                            key={`${slice.label}-${idx}`}
                                            onMouseEnter={() => setHoveredIdx(idx)}
                                            onMouseLeave={() => setHoveredIdx(null)}
                                            className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                                                hoveredIdx === idx
                                                    ? "bg-slate-50 border-slate-300"
                                                    : "border-slate-100 hover:bg-slate-50/70"
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="w-3 h-3 rounded-full flex-shrink-0"
                                                    style={{ backgroundColor: slice.color }}
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-slate-800 truncate">{slice.label}</p>
                                                    <p className="text-[10px] text-slate-400 truncate">{slice.secondaryLabel}</p>
                                                </div>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-xs font-black text-slate-900">{formatVal(slice.value)}</p>
                                                <p className="text-[10px] font-bold text-slate-500">{pct}%</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

