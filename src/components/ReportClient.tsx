"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    Search,
    CalendarDays,
    Filter,
    RotateCcw,
    FileDown,
    IndianRupee,
    ShoppingBag,
    FileText,
    TrendingUp,
    Layers,
    CreditCard,
    Users,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    X,
    Package,
    Tag,
} from "lucide-react";
import type { ReportAnalyticsResult, ReportSortBy } from "@/lib/services/ReportService";
import ReportChartBuilder from "./ReportChartBuilder";

interface ReportClientProps {
    report: ReportAnalyticsResult;
}

const DATE_PRESETS = [
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "7d", label: "Last 7 Days" },
    { id: "15d", label: "Last 15 Days" },
    { id: "30d", label: "Last 30 Days" },
    { id: "90d", label: "Last 90 Days" },
    { id: "month", label: "This Month" },
    { id: "last_month", label: "Last Month" },
    { id: "all", label: "All Time" },
    { id: "custom", label: "Custom" },
];

export default function ReportClient({ report }: ReportClientProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const { appliedFilters, summary, categoryBreakdown, itemBreakdown, paymentBreakdown, dailyTrend, topCustomers, availableCategories } = report;

    const [searchQuery, setSearchQuery] = useState(appliedFilters.search);
    const [startDate, setStartDate] = useState(appliedFilters.startDate);
    const [endDate, setEndDate] = useState(appliedFilters.endDate);
    const [isCustomOpen, setIsCustomOpen] = useState(appliedFilters.datePreset === "custom");
    const [showAllItems, setShowAllItems] = useState(false);

    useEffect(() => {
        setSearchQuery(appliedFilters.search);
        setStartDate(appliedFilters.startDate);
        setEndDate(appliedFilters.endDate);
        setIsCustomOpen(appliedFilters.datePreset === "custom");
    }, [appliedFilters.search, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.datePreset]);

    const pushParams = (updates: Record<string, string | null>) => {
        const params = new URLSearchParams(searchParams.toString());
        for (const [k, v] of Object.entries(updates)) {
            if (v === null || v === "") {
                params.delete(k);
            } else {
                params.set(k, v);
            }
        }
        const qs = params.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
    };

    // Debounced search
    useEffect(() => {
        const t = setTimeout(() => {
            if (searchQuery.trim() === appliedFilters.search) return;
            pushParams({ search: searchQuery.trim() || null });
        }, 400);
        return () => clearTimeout(t);
    }, [searchQuery, appliedFilters.search]);

    const handlePresetClick = (presetId: string) => {
        if (presetId === "custom") {
            setIsCustomOpen(true);
            return;
        }
        setIsCustomOpen(false);
        pushParams({
            datePreset: presetId,
            startDate: null,
            endDate: null,
        });
    };

    const handleApplyCustomDates = () => {
        pushParams({
            datePreset: "custom",
            startDate: startDate || null,
            endDate: endDate || null,
        });
    };

    const handleSort = (column: ReportSortBy) => {
        const nextDir =
            appliedFilters.sortBy === column && appliedFilters.sortDir === "desc" ? "asc" : "desc";
        pushParams({ sortBy: column, sortDir: nextDir });
    };

    const handleResetAll = () => {
        setSearchQuery("");
        setStartDate("");
        setEndDate("");
        setIsCustomOpen(false);
        router.push(pathname);
    };

    const getExportUrl = (type: "items" | "categories") => {
        const params = new URLSearchParams();
        params.set("type", type);
        params.set("datePreset", appliedFilters.datePreset);
        if (appliedFilters.startDate) params.set("startDate", appliedFilters.startDate);
        if (appliedFilters.endDate) params.set("endDate", appliedFilters.endDate);
        if (appliedFilters.status !== "all") params.set("status", appliedFilters.status);
        if (appliedFilters.paymentType !== "all") params.set("paymentType", appliedFilters.paymentType);
        if (appliedFilters.category !== "all") params.set("category", appliedFilters.category);
        if (appliedFilters.search) params.set("search", appliedFilters.search);
        params.set("sortBy", appliedFilters.sortBy);
        params.set("sortDir", appliedFilters.sortDir);
        return `/api/v1/reports/export?${params.toString()}`;
    };

    const formatCurrency = (val: number) =>
        `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const isNonDefaultFilter =
        appliedFilters.datePreset !== "30d" ||
        appliedFilters.status !== "all" ||
        appliedFilters.paymentType !== "all" ||
        appliedFilters.category !== "all" ||
        Boolean(appliedFilters.search);

    const maxDailyRevenue = Math.max(...dailyTrend.map((d) => d.revenue), 1);
    const displayedItems = showAllItems ? itemBreakdown : itemBreakdown.slice(0, 25);

    const SortIcon = ({ col }: { col: ReportSortBy }) => {
        if (appliedFilters.sortBy !== col) return <ArrowUpDown size={12} className="text-slate-300" />;
        return appliedFilters.sortDir === "asc" ? (
            <ArrowUp size={12} className="text-blue-600" />
        ) : (
            <ArrowDown size={12} className="text-blue-600" />
        );
    };

    return (
        <div className="space-y-6">
            {/* 1. Filter & Search Control Bar */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm space-y-4">
                {/* Top row: Search + Category Dropdown + Export Actions */}
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                    <div className="flex flex-col sm:flex-row gap-3 flex-1">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                            <input
                                type="text"
                                placeholder="Search item, category, customer, phone, or bill ID..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm font-medium outline-none text-slate-900 placeholder:text-slate-400"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery("");
                                        pushParams({ search: null });
                                    }}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                                    title="Clear search"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>

                        {/* Category Select */}
                        <div className="relative min-w-[200px]">
                            <Tag size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <select
                                value={appliedFilters.category}
                                onChange={(e) => pushParams({ category: e.target.value === "all" ? null : e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
                                aria-label="Filter by category"
                            >
                                <option value="all">All Categories</option>
                                {availableCategories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Export & Reset Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={getExportUrl("items")}
                            download
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-500/20 transition-all active:scale-95"
                        >
                            <FileDown size={15} />
                            <span>Export Items CSV</span>
                        </a>
                        <a
                            href={getExportUrl("categories")}
                            download
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 text-xs font-bold rounded-xl transition-all"
                        >
                            <FileDown size={15} className="text-blue-600" />
                            <span>Export Categories CSV</span>
                        </a>
                        {isNonDefaultFilter && (
                            <button
                                type="button"
                                onClick={handleResetAll}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                            >
                                <RotateCcw size={14} />
                                <span>Reset</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Date Presets Row */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-xs font-black text-slate-500 uppercase tracking-wider">
                        <CalendarDays size={15} className="text-blue-600" />
                        <span>Date Range:</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {DATE_PRESETS.map((p) => {
                            const active = appliedFilters.datePreset === p.id;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handlePresetClick(p.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        active
                                            ? "bg-blue-600 text-white shadow-sm ring-2 ring-blue-600 ring-offset-1"
                                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                    }`}
                                >
                                    {p.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Custom Date Picker Drawer */}
                {isCustomOpen && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                            <span>From:</span>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                            <span>To:</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={handleApplyCustomDates}
                            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm"
                        >
                            Apply Range
                        </button>
                    </div>
                )}

                {/* Status & Payment Mode Row */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-500 uppercase tracking-wider mr-1">
                            <Filter size={14} className="text-blue-600" />
                            Status:
                        </span>
                        {[
                            { id: "all", label: "All" },
                            { id: "active", label: "Active (Excl. Cancelled)" },
                            { id: "paid", label: "Paid" },
                            { id: "unpaid", label: "Unpaid" },
                            { id: "cancelled", label: "Cancelled" },
                        ].map((st) => {
                            const active = appliedFilters.status === st.id;
                            return (
                                <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => pushParams({ status: st.id === "all" ? null : st.id })}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                        active
                                            ? "bg-slate-900 text-white shadow-sm"
                                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                    }`}
                                >
                                    {st.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-500 uppercase tracking-wider mr-1">
                            <CreditCard size={14} className="text-purple-600" />
                            Payment:
                        </span>
                        {["all", "Cash", "UPI", "Card"].map((pm) => {
                            const active = appliedFilters.paymentType === pm;
                            return (
                                <button
                                    key={pm}
                                    type="button"
                                    onClick={() => pushParams({ paymentType: pm === "all" ? null : pm })}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                        active
                                            ? "bg-purple-600 text-white shadow-sm"
                                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                    }`}
                                >
                                    {pm === "all" ? "All Modes" : pm}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* 2. Executive KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-emerald-200/70 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Net Revenue</span>
                        <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                            <IndianRupee size={18} />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-emerald-700 mt-2">{formatCurrency(summary.netRevenue)}</p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1.5">
                        Discounts: ₹{summary.totalDiscount.toLocaleString("en-IN")}
                        {summary.cancelledBills > 0 && ` · Cancelled: ₹${summary.cancelledRevenue.toLocaleString("en-IN")}`}
                    </p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Total Bills</span>
                        <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                            <FileText size={18} />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-2">{summary.totalBills.toLocaleString("en-IN")}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px] font-bold">
                        <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Paid: {summary.paidBills}</span>
                        {summary.unpaidBills > 0 && (
                            <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Unpaid: {summary.unpaidBills}</span>
                        )}
                        {summary.cancelledBills > 0 && (
                            <span className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">Cancelled: {summary.cancelledBills}</span>
                        )}
                    </div>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Items Sold (Qty)</span>
                        <div className="p-2.5 bg-orange-50 text-orange-600 rounded-xl">
                            <Package size={18} />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-2">{summary.totalItemsSold.toLocaleString("en-IN")}</p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1.5">
                        Across {summary.uniqueItemsCount} unique {summary.uniqueItemsCount === 1 ? "item" : "items"}
                    </p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Avg. Order Value</span>
                        <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                            <ShoppingBag size={18} />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-2">{formatCurrency(summary.avgOrderValue)}</p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1.5">
                        Based on {summary.activeBills} active {summary.activeBills === 1 ? "bill" : "bills"}
                    </p>
                </div>
            </div>

            {/* 3. Interactive Graphical Report (User-selectable Graph Type, Data & Metric) */}
            <ReportChartBuilder report={report} />

            {/* 4. Daily Sales Trend + Payment Mode Breakdown */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Daily Trend Chart */}
                <div className="xl:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                            <TrendingUp size={18} className="text-blue-600" />
                            Daily Sales Trend
                        </h2>
                        <span className="text-xs font-semibold text-slate-400">
                            {dailyTrend.length} {dailyTrend.length === 1 ? "day" : "days"} with activity
                        </span>
                    </div>

                    {dailyTrend.length > 0 ? (
                        <div className="space-y-3">
                            <div className="flex items-end gap-1.5 h-44 pt-4 overflow-x-auto pb-2">
                                {dailyTrend.map((day) => {
                                    const heightPct = Math.max(6, Math.round((day.revenue / maxDailyRevenue) * 100));
                                    return (
                                        <div
                                            key={day.dateKey}
                                            className="flex-1 min-w-[28px] flex flex-col items-center justify-end h-full group relative"
                                        >
                                            <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-2 z-20 bg-slate-900 text-white text-[10px] font-bold px-2 py-1 rounded-lg whitespace-nowrap shadow-lg">
                                                {day.label}: {formatCurrency(day.revenue)} ({day.billCount} bills, {day.itemsSold} items)
                                            </div>
                                            <div
                                                className="w-full max-w-[36px] bg-gradient-to-t from-blue-600 to-indigo-500 hover:from-blue-700 hover:to-indigo-600 rounded-t-lg transition-all"
                                                style={{ height: `${heightPct}%` }}
                                            />
                                            <span className="text-[10px] font-semibold text-slate-400 mt-1.5 truncate max-w-full">
                                                {day.label}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        <div className="h-44 flex items-center justify-center text-sm font-semibold text-slate-400">
                            No sales data in the selected date range.
                        </div>
                    )}
                </div>

                {/* Payment Mode Breakdown */}
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2 mb-4">
                        <CreditCard size={18} className="text-purple-600" />
                        Payment Mode Split
                    </h2>
                    {paymentBreakdown.length > 0 ? (
                        <div className="space-y-4">
                            {paymentBreakdown.map((pm) => {
                                const barColor =
                                    pm.paymentType === "Cash"
                                        ? "bg-emerald-500"
                                        : pm.paymentType === "UPI"
                                        ? "bg-purple-500"
                                        : "bg-blue-500";
                                return (
                                    <div key={pm.paymentType} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs font-bold">
                                            <span className="text-slate-800">
                                                {pm.paymentType} ({pm.billCount} {pm.billCount === 1 ? "bill" : "bills"})
                                            </span>
                                            <span className="text-slate-900 font-black">
                                                {formatCurrency(pm.revenue)} ({pm.sharePercent}%)
                                            </span>
                                        </div>
                                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full ${barColor} rounded-full transition-all`}
                                                style={{ width: `${pm.sharePercent}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="h-36 flex items-center justify-center text-sm font-semibold text-slate-400">
                            No payment data for selected filters.
                        </div>
                    )}
                </div>
            </div>

            {/* 4. Category-wise Sales Breakdown */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                            <Layers size={18} className="text-orange-500" />
                            Category-wise Sales Breakdown
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Click any category row to filter the entire report by that category.
                        </p>
                    </div>
                    {appliedFilters.category !== "all" && (
                        <button
                            type="button"
                            onClick={() => pushParams({ category: null })}
                            className="inline-flex items-center gap-1 px-3 py-1 bg-orange-50 text-orange-700 border border-orange-200 rounded-lg text-xs font-bold hover:bg-orange-100"
                        >
                            <X size={13} />
                            <span>Clear Category: {appliedFilters.category}</span>
                        </button>
                    )}
                </div>
                {categoryBreakdown.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50/80 border-b border-slate-100">
                                <tr>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider">Category</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Unique Items</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Qty Sold</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Bills</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Revenue</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider w-44">Sales Share</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {categoryBreakdown.map((cat) => {
                                    const isSelected = appliedFilters.category.toLowerCase() === cat.category.toLowerCase();
                                    return (
                                        <tr
                                            key={cat.category}
                                            onClick={() =>
                                                pushParams({ category: isSelected ? null : cat.category })
                                            }
                                            className={`cursor-pointer transition-colors ${
                                                isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                                            }`}
                                        >
                                            <td className="px-5 py-3.5 font-bold text-slate-900">
                                                <div className="flex items-center gap-2.5">
                                                    <span
                                                        className="w-3 h-3 rounded-full flex-shrink-0"
                                                        style={{ backgroundColor: cat.color }}
                                                    />
                                                    <span>{cat.category}</span>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-semibold text-slate-600">{cat.uniqueItems}</td>
                                            <td className="px-5 py-3.5 text-right font-black text-slate-900">{cat.quantitySold.toLocaleString("en-IN")}</td>
                                            <td className="px-5 py-3.5 text-right font-semibold text-slate-600">{cat.billCount}</td>
                                            <td className="px-5 py-3.5 text-right font-black text-emerald-700">{formatCurrency(cat.revenue)}</td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full"
                                                            style={{ width: `${cat.sharePercent}%`, backgroundColor: cat.color }}
                                                        />
                                                    </div>
                                                    <span className="text-xs font-bold text-slate-600 w-11 text-right">{cat.sharePercent}%</span>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-8 text-center text-sm font-semibold text-slate-400">
                        No category sales found for the selected filters.
                    </div>
                )}
            </div>

            {/* 5. Item-wise Sales Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                            <Package size={18} className="text-blue-600" />
                            Item-wise Sales Breakdown ({itemBreakdown.length})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Exact quantities and revenue for every item sold under your active filters.
                        </p>
                    </div>
                    {itemBreakdown.length > 25 && (
                        <button
                            type="button"
                            onClick={() => setShowAllItems((v) => !v)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold"
                        >
                            {showAllItems ? "Show Top 25" : `Show All ${itemBreakdown.length} Items`}
                        </button>
                    )}
                </div>

                {displayedItems.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50/80 border-b border-slate-100">
                                <tr>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                                        <button type="button" onClick={() => handleSort("name")} className="inline-flex items-center gap-1 hover:text-slate-900">
                                            Item Name <SortIcon col="name" />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider">Category</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">
                                        <button type="button" onClick={() => handleSort("quantity")} className="inline-flex items-center gap-1 hover:text-slate-900">
                                            Qty Sold <SortIcon col="quantity" />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">
                                        <button type="button" onClick={() => handleSort("avgPrice")} className="inline-flex items-center gap-1 hover:text-slate-900">
                                            Avg Price <SortIcon col="avgPrice" />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">
                                        <button type="button" onClick={() => handleSort("bills")} className="inline-flex items-center gap-1 hover:text-slate-900">
                                            Bills <SortIcon col="bills" />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">
                                        <button type="button" onClick={() => handleSort("revenue")} className="inline-flex items-center gap-1 hover:text-slate-900">
                                            Revenue <SortIcon col="revenue" />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Share</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {displayedItems.map((it) => (
                                    <tr key={`${it.name}__${it.category}`} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="px-5 py-3.5 font-bold text-slate-900">{it.name}</td>
                                        <td className="px-5 py-3.5">
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                                                <span
                                                    className="w-2 h-2 rounded-full"
                                                    style={{ backgroundColor: it.categoryColor }}
                                                />
                                                {it.category}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-black text-slate-900">{it.quantitySold.toLocaleString("en-IN")}</td>
                                        <td className="px-5 py-3.5 text-right font-semibold text-slate-600">{formatCurrency(it.avgPrice)}</td>
                                        <td className="px-5 py-3.5 text-right font-semibold text-slate-600">{it.billCount}</td>
                                        <td className="px-5 py-3.5 text-right font-black text-emerald-700">{formatCurrency(it.revenue)}</td>
                                        <td className="px-5 py-3.5 text-right text-xs font-bold text-slate-500">{it.sharePercent}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-8 text-center text-sm font-semibold text-slate-400">
                        No items match your current filter criteria.
                    </div>
                )}
            </div>

            {/* 6. Top Customers Leaderboard */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <Users size={18} className="text-indigo-600" />
                        Top Customers in Period
                    </h2>
                    <Link href="/customers" className="text-xs font-bold text-blue-600 hover:underline">
                        View All Customers
                    </Link>
                </div>
                {topCustomers.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50/80 border-b border-slate-100">
                                <tr>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider">Customer</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider">Phone</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Bills</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Last Purchase</th>
                                    <th className="px-5 py-3 text-[11px] font-black text-slate-500 uppercase tracking-wider text-right">Total Spent</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {topCustomers.map((c) => (
                                    <tr key={c.customerId} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="px-5 py-3.5 font-bold text-slate-900">
                                            {c.customerId !== "guest" ? (
                                                <Link href={`/customers/${c.customerId}`} className="text-blue-700 hover:underline">
                                                    {c.name}
                                                </Link>
                                            ) : (
                                                <span>{c.name}</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 font-semibold text-slate-600">{c.phoneNumber}</td>
                                        <td className="px-5 py-3.5 text-right font-bold text-slate-800">{c.billCount}</td>
                                        <td className="px-5 py-3.5 text-right text-xs font-semibold text-slate-500">{c.lastPurchaseDate}</td>
                                        <td className="px-5 py-3.5 text-right font-black text-emerald-700">{formatCurrency(c.totalSpent)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-8 text-center text-sm font-semibold text-slate-400">
                        No customer purchases in the selected period.
                    </div>
                )}
            </div>
        </div>
    );
}

