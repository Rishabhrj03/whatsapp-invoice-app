import mongoose from "mongoose";
import Invoice from "@/models/Invoice";
import MenuEntry from "@/models/MenuEntry";
import Category from "@/models/Category";
import Customer from "@/models/Customer";
import { escapeRegex } from "@/lib/security";

export type ReportDatePreset =
    | "today"
    | "yesterday"
    | "7d"
    | "15d"
    | "30d"
    | "90d"
    | "month"
    | "last_month"
    | "all"
    | "custom";

export type ReportStatusFilter = "all" | "active" | "paid" | "unpaid" | "cancelled";
export type ReportPaymentFilter = "all" | "Cash" | "UPI" | "Card";
export type ReportSortBy = "revenue" | "quantity" | "name" | "avgPrice" | "bills";
export type ReportSortDir = "asc" | "desc";

export interface ReportFilterParams {
    effectiveUserId: string;
    datePreset?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    paymentType?: string;
    category?: string;
    search?: string;
    sortBy?: string;
    sortDir?: string;
}

export interface ReportSummary {
    totalBills: number;
    activeBills: number;
    paidBills: number;
    unpaidBills: number;
    cancelledBills: number;
    netRevenue: number;
    grossRevenue: number;
    paidRevenue: number;
    unpaidRevenue: number;
    cancelledRevenue: number;
    totalDiscount: number;
    totalItemsSold: number;
    uniqueItemsCount: number;
    avgOrderValue: number;
}

export interface CategorySalesRow {
    category: string;
    color: string;
    uniqueItems: number;
    quantitySold: number;
    revenue: number;
    billCount: number;
    sharePercent: number;
}

export interface ItemSalesRow {
    name: string;
    category: string;
    categoryColor: string;
    quantitySold: number;
    revenue: number;
    avgPrice: number;
    billCount: number;
    sharePercent: number;
}

export interface PaymentModeRow {
    paymentType: string;
    billCount: number;
    revenue: number;
    sharePercent: number;
}

export interface DailyTrendRow {
    dateKey: string;
    label: string;
    billCount: number;
    itemsSold: number;
    revenue: number;
}

export interface TopCustomerRow {
    customerId: string;
    name: string;
    phoneNumber: string;
    billCount: number;
    totalSpent: number;
    lastPurchaseDate: string;
}

export interface ReportAnalyticsResult {
    appliedFilters: {
        datePreset: ReportDatePreset;
        startDate: string;
        endDate: string;
        status: ReportStatusFilter;
        paymentType: ReportPaymentFilter;
        category: string;
        search: string;
        sortBy: ReportSortBy;
        sortDir: ReportSortDir;
    };
    summary: ReportSummary;
    categoryBreakdown: CategorySalesRow[];
    itemBreakdown: ItemSalesRow[];
    paymentBreakdown: PaymentModeRow[];
    dailyTrend: DailyTrendRow[];
    topCustomers: TopCustomerRow[];
    availableCategories: string[];
}

const VALID_DATE_PRESETS = new Set<ReportDatePreset>([
    "today",
    "yesterday",
    "7d",
    "15d",
    "30d",
    "90d",
    "month",
    "last_month",
    "all",
    "custom",
]);
const VALID_STATUSES = new Set<ReportStatusFilter>(["all", "active", "paid", "unpaid", "cancelled"]);
const VALID_PAYMENTS = new Set<ReportPaymentFilter>(["all", "Cash", "UPI", "Card"]);
const VALID_SORT_BY = new Set<ReportSortBy>(["revenue", "quantity", "name", "avgPrice", "bills"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getIstParts(d: Date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    })
        .format(d)
        .split("-");
    return { year: parts[0], month: parts[1], day: parts[2] };
}

function getIstDateKey(d: Date): string {
    const p = getIstParts(d);
    return `${p.year}-${p.month}-${p.day}`;
}

function formatIstShortLabel(dateKey: string): string {
    const d = new Date(`${dateKey}T12:00:00.000+05:30`);
    return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        timeZone: "Asia/Kolkata",
    });
}

export function resolveReportDateRange(
    preset: ReportDatePreset,
    startDate?: string,
    endDate?: string,
    now: Date = new Date()
): { dateStart: Date | null; dateEnd: Date | null } {
    let dateStart: Date | null = null;
    let dateEnd: Date | null = null;

    const istNow = getIstParts(now);

    if (preset === "today") {
        dateStart = new Date(`${istNow.year}-${istNow.month}-${istNow.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${istNow.year}-${istNow.month}-${istNow.day}T23:59:59.999+05:30`);
    } else if (preset === "yesterday") {
        const y = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const istY = getIstParts(y);
        dateStart = new Date(`${istY.year}-${istY.month}-${istY.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${istY.year}-${istY.month}-${istY.day}T23:59:59.999+05:30`);
    } else if (preset === "7d" || preset === "15d" || preset === "30d" || preset === "90d") {
        const days = preset === "7d" ? 6 : preset === "15d" ? 14 : preset === "30d" ? 29 : 89;
        const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        const istFrom = getIstParts(from);
        dateStart = new Date(`${istFrom.year}-${istFrom.month}-${istFrom.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${istNow.year}-${istNow.month}-${istNow.day}T23:59:59.999+05:30`);
    } else if (preset === "month") {
        dateStart = new Date(`${istNow.year}-${istNow.month}-01T00:00:00.000+05:30`);
        dateEnd = new Date(`${istNow.year}-${istNow.month}-${istNow.day}T23:59:59.999+05:30`);
    } else if (preset === "last_month") {
        const yr = parseInt(istNow.year, 10);
        const mo = parseInt(istNow.month, 10); // 1-12
        const prevMo = mo === 1 ? 12 : mo - 1;
        const prevYr = mo === 1 ? yr - 1 : yr;
        const lastDay = new Date(Date.UTC(prevYr, prevMo, 0)).getUTCDate();
        const prevMoStr = String(prevMo).padStart(2, "0");
        const lastDayStr = String(lastDay).padStart(2, "0");
        dateStart = new Date(`${prevYr}-${prevMoStr}-01T00:00:00.000+05:30`);
        dateEnd = new Date(`${prevYr}-${prevMoStr}-${lastDayStr}T23:59:59.999+05:30`);
    } else if (preset === "custom") {
        if (startDate && ISO_DATE_RE.test(startDate)) {
            dateStart = new Date(`${startDate}T00:00:00.000+05:30`);
        }
        if (endDate && ISO_DATE_RE.test(endDate)) {
            dateEnd = new Date(`${endDate}T23:59:59.999+05:30`);
        }
    }

    return { dateStart, dateEnd };
}

function normalizeStatus(status?: string | null): "paid" | "unpaid" | "cancelled" {
    const s = (status || "Paid").toLowerCase();
    if (s === "cancelled") return "cancelled";
    if (s === "unpaid") return "unpaid";
    return "paid"; // Paid, Sent, null, undefined
}

export async function getReportAnalytics(params: ReportFilterParams): Promise<ReportAnalyticsResult> {
    const safeStartDate = params.startDate && ISO_DATE_RE.test(params.startDate) ? params.startDate : "";
    const safeEndDate = params.endDate && ISO_DATE_RE.test(params.endDate) ? params.endDate : "";

    const rawPreset = (params.datePreset || (safeStartDate || safeEndDate ? "custom" : "30d")) as ReportDatePreset;
    const datePreset: ReportDatePreset = VALID_DATE_PRESETS.has(rawPreset) ? rawPreset : "30d";

    const rawStatus = (params.status || "all").toLowerCase() as ReportStatusFilter;
    const status: ReportStatusFilter = VALID_STATUSES.has(rawStatus) ? rawStatus : "all";

    const rawPayment = (params.paymentType || "all") as ReportPaymentFilter;
    const paymentType: ReportPaymentFilter = VALID_PAYMENTS.has(rawPayment) ? rawPayment : "all";

    const category = (params.category || "all").trim().slice(0, 80);
    const search = (params.search || "").trim().slice(0, 100);

    const rawSortBy = (params.sortBy || "revenue") as ReportSortBy;
    const sortBy: ReportSortBy = VALID_SORT_BY.has(rawSortBy) ? rawSortBy : "revenue";
    const sortDir: ReportSortDir = params.sortDir === "asc" ? "asc" : "desc";

    const emptyResult: ReportAnalyticsResult = {
        appliedFilters: {
            datePreset,
            startDate: safeStartDate,
            endDate: safeEndDate,
            status,
            paymentType,
            category,
            search,
            sortBy,
            sortDir,
        },
        summary: {
            totalBills: 0,
            activeBills: 0,
            paidBills: 0,
            unpaidBills: 0,
            cancelledBills: 0,
            netRevenue: 0,
            grossRevenue: 0,
            paidRevenue: 0,
            unpaidRevenue: 0,
            cancelledRevenue: 0,
            totalDiscount: 0,
            totalItemsSold: 0,
            uniqueItemsCount: 0,
            avgOrderValue: 0,
        },
        categoryBreakdown: [],
        itemBreakdown: [],
        paymentBreakdown: [],
        dailyTrend: [],
        topCustomers: [],
        availableCategories: [],
    };

    if (!params.effectiveUserId || !mongoose.Types.ObjectId.isValid(params.effectiveUserId)) {
        return emptyResult;
    }

    const userObjectId = new mongoose.Types.ObjectId(params.effectiveUserId);

    // 1. Build base MongoDB invoice query (strictly tenant-scoped)
    const invoiceQuery: Record<string, any> = { userId: userObjectId };
    const andConditions: any[] = [];

    if (status === "paid") {
        andConditions.push({
            $or: [{ status: { $in: ["Paid", "Sent", null] } }, { status: { $exists: false } }],
        });
    } else if (status === "unpaid") {
        andConditions.push({ status: "Unpaid" });
    } else if (status === "cancelled") {
        andConditions.push({ status: "Cancelled" });
    } else if (status === "active") {
        andConditions.push({ status: { $ne: "Cancelled" } });
    }

    if (paymentType !== "all") {
        andConditions.push({ paymentType });
    }

    const { dateStart, dateEnd } = resolveReportDateRange(datePreset, safeStartDate, safeEndDate);
    if (dateStart || dateEnd) {
        const dateRange: Record<string, Date> = {};
        if (dateStart) dateRange.$gte = dateStart;
        if (dateEnd) dateRange.$lte = dateEnd;
        andConditions.push({
            $or: [{ date: dateRange }, { createdAt: dateRange }],
        });
    }

    if (andConditions.length > 0) {
        invoiceQuery.$and = andConditions;
    }

    // 2. Fetch tenant-scoped MenuEntries, Categories, and matching Invoices in parallel
    const [menuEntries, categories, invoices] = await Promise.all([
        MenuEntry.find({ userId: userObjectId }).select("_id name category").lean(),
        Category.find({ userId: userObjectId }).select("name color").lean(),
        Invoice.find(invoiceQuery)
            .populate({ path: "customer", select: "_id name phoneNumber" })
            .sort({ date: -1, createdAt: -1 })
            .lean(),
    ]);

    // 3. Build category lookup maps
    const menuById = new Map<string, string>();
    const menuByName = new Map<string, string>();
    const availableCatSet = new Set<string>();

    for (const c of categories as any[]) {
        if (c.name) availableCatSet.add(c.name.trim());
    }

    for (const m of menuEntries as any[]) {
        const cat = (m.category || "").trim() || "Uncategorized";
        if (m._id) menuById.set(m._id.toString(), cat);
        if (m.name) menuByName.set(m.name.trim().toLowerCase(), cat);
        if (cat !== "Uncategorized") availableCatSet.add(cat);
    }

    const categoryColorMap = new Map<string, string>();
    for (const c of categories as any[]) {
        if (c.name) {
            categoryColorMap.set(c.name.trim().toLowerCase(), c.color || "#64748b");
        }
    }

    const resolveCategory = (item: any): string => {
        if (item.menuEntryId) {
            const byId = menuById.get(item.menuEntryId.toString());
            if (byId) return byId;
        }
        if (item.name) {
            const byName = menuByName.get(item.name.trim().toLowerCase());
            if (byName) return byName;
        }
        return "Uncategorized";
    };

    const getCategoryColor = (catName: string): string => {
        if (catName === "Uncategorized") return "#94a3b8";
        return categoryColorMap.get(catName.trim().toLowerCase()) || "#3b82f6";
    };

    // Prepare safe regex for search (ReDoS-proof)
    const searchLower = search.toLowerCase();
    const searchRegex = search ? new RegExp(escapeRegex(search), "i") : null;
    const categoryFilterLower = category && category !== "all" ? category.toLowerCase() : null;

    // 4. Aggregate all metrics in a single deterministic pass
    let totalBills = 0;
    let activeBills = 0;
    let paidBills = 0;
    let unpaidBills = 0;
    let cancelledBills = 0;

    let netRevenue = 0;
    let grossRevenue = 0;
    let paidRevenue = 0;
    let unpaidRevenue = 0;
    let cancelledRevenue = 0;
    let totalDiscount = 0;
    let totalItemsSold = 0;

    const itemMap = new Map<
        string,
        {
            name: string;
            category: string;
            quantitySold: number;
            revenue: number;
            bills: Set<string>;
        }
    >();

    const categoryMap = new Map<
        string,
        {
            category: string;
            uniqueItems: Set<string>;
            quantitySold: number;
            revenue: number;
            bills: Set<string>;
        }
    >();

    const paymentMap = new Map<string, { billCount: number; revenue: number }>();
    const dailyMap = new Map<string, { billCount: number; itemsSold: number; revenue: number }>();
    const customerMap = new Map<
        string,
        { customerId: string; name: string; phoneNumber: string; billCount: number; totalSpent: number; lastDate: Date }
    >();

    for (const inv of invoices as any[]) {
        const invId = inv._id.toString();
        const cust = inv.customer as any;
        const custName = cust?.name || "Guest";
        const custPhone = cust?.phoneNumber || "";

        // Resolve items with categories
        const resolvedItems = (inv.items || []).map((item: any) => {
            const itemCat = resolveCategory(item);
            if (itemCat === "Uncategorized") availableCatSet.add("Uncategorized");
            return {
                name: (item.name || "Unnamed Item").trim(),
                category: itemCat,
                price: Number(item.price) || 0,
                quantity: Number(item.quantity) || 0,
            };
        });

        // Filter items if category or search filter is active
        const customerOrBillMatchesSearch = searchRegex
            ? searchRegex.test(custName) ||
              searchRegex.test(custPhone) ||
              invId.toLowerCase().includes(searchLower)
            : true;

        const matchingItems = resolvedItems.filter((it: any) => {
            if (categoryFilterLower && it.category.toLowerCase() !== categoryFilterLower) {
                return false;
            }
            if (searchRegex && !customerOrBillMatchesSearch) {
                return searchRegex.test(it.name) || searchRegex.test(it.category);
            }
            return true;
        });

        // If category filter is active, skip invoices that have 0 items in that category
        if (categoryFilterLower && matchingItems.length === 0) {
            continue;
        }

        // If search is active, skip invoices where neither customer/bill nor any item matched
        if (searchRegex && !customerOrBillMatchesSearch && matchingItems.length === 0) {
            continue;
        }

        const normStatus = normalizeStatus(inv.status);
        const invAmount = Number(inv.totalAmount) || 0;
        const invDiscount = Number(inv.discountAmount) || 0;

        // If category filter or item-level search is active (and bill wasn't matched by customer),
        // use matching items' revenue for item-scoped revenue accuracy, otherwise full invoice amount
        const isItemScoped = Boolean(categoryFilterLower) || (Boolean(searchRegex) && !customerOrBillMatchesSearch);
        const scopedAmount = isItemScoped
            ? matchingItems.reduce((sum: number, it: any) => sum + it.price * it.quantity, 0)
            : invAmount;

        totalBills += 1;
        grossRevenue += scopedAmount;

        if (normStatus === "cancelled") {
            cancelledBills += 1;
            cancelledRevenue += scopedAmount;
        } else {
            activeBills += 1;
            netRevenue += scopedAmount;
            if (!isItemScoped) {
                totalDiscount += invDiscount;
            }
            if (normStatus === "paid") {
                paidBills += 1;
                paidRevenue += scopedAmount;
            } else {
                unpaidBills += 1;
                unpaidRevenue += scopedAmount;
            }
        }

        // Only count sold items, category sales, payment modes, daily trends, and top customers for non-cancelled bills
        // (unless user explicitly filtered to status === "cancelled")
        const includeInSalesBreakdowns = status === "cancelled" ? normStatus === "cancelled" : normStatus !== "cancelled";

        if (includeInSalesBreakdowns) {
            let billItemsQty = 0;

            for (const it of matchingItems) {
                const lineRevenue = it.price * it.quantity;
                totalItemsSold += it.quantity;
                billItemsQty += it.quantity;

                // Item breakdown
                const itemKey = `${it.name.toLowerCase()}__${it.category.toLowerCase()}`;
                const existingItem = itemMap.get(itemKey);
                if (existingItem) {
                    existingItem.quantitySold += it.quantity;
                    existingItem.revenue += lineRevenue;
                    existingItem.bills.add(invId);
                } else {
                    itemMap.set(itemKey, {
                        name: it.name,
                        category: it.category,
                        quantitySold: it.quantity,
                        revenue: lineRevenue,
                        bills: new Set([invId]),
                    });
                }

                // Category breakdown
                const catKey = it.category.toLowerCase();
                const existingCat = categoryMap.get(catKey);
                if (existingCat) {
                    existingCat.uniqueItems.add(it.name.toLowerCase());
                    existingCat.quantitySold += it.quantity;
                    existingCat.revenue += lineRevenue;
                    existingCat.bills.add(invId);
                } else {
                    categoryMap.set(catKey, {
                        category: it.category,
                        uniqueItems: new Set([it.name.toLowerCase()]),
                        quantitySold: it.quantity,
                        revenue: lineRevenue,
                        bills: new Set([invId]),
                    });
                }
            }

            // Payment mode breakdown
            const pType = inv.paymentType || "Cash";
            const existingPay = paymentMap.get(pType) || { billCount: 0, revenue: 0 };
            existingPay.billCount += 1;
            existingPay.revenue += scopedAmount;
            paymentMap.set(pType, existingPay);

            // Daily trend
            const recordDate = new Date(inv.date || inv.createdAt || Date.now());
            const dateKey = getIstDateKey(recordDate);
            const existingDay = dailyMap.get(dateKey) || { billCount: 0, itemsSold: 0, revenue: 0 };
            existingDay.billCount += 1;
            existingDay.itemsSold += billItemsQty;
            existingDay.revenue += scopedAmount;
            dailyMap.set(dateKey, existingDay);

            // Customer breakdown (exclude Guest from named customer leaderboard or group as Guest)
            const custKey = cust?._id ? cust._id.toString() : "guest";
            const existingCust = customerMap.get(custKey);
            if (existingCust) {
                existingCust.billCount += 1;
                existingCust.totalSpent += scopedAmount;
                if (recordDate > existingCust.lastDate) existingCust.lastDate = recordDate;
            } else {
                customerMap.set(custKey, {
                    customerId: custKey,
                    name: cust?.name || "Guest Customer",
                    phoneNumber: cust?.phoneNumber || "Walk-in",
                    billCount: 1,
                    totalSpent: scopedAmount,
                    lastDate: recordDate,
                });
            }
        }
    }

    // 5. Finalize & sort breakdown arrays
    const totalItemRevenue = Array.from(itemMap.values()).reduce((s, r) => s + r.revenue, 0);
    const totalPaymentRevenue = Array.from(paymentMap.values()).reduce((s, r) => s + r.revenue, 0);

    const categoryBreakdown: CategorySalesRow[] = Array.from(categoryMap.values())
        .map((c) => ({
            category: c.category,
            color: getCategoryColor(c.category),
            uniqueItems: c.uniqueItems.size,
            quantitySold: c.quantitySold,
            revenue: Number(c.revenue.toFixed(2)),
            billCount: c.bills.size,
            sharePercent: totalItemRevenue > 0 ? Number(((c.revenue / totalItemRevenue) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue);

    const itemBreakdown: ItemSalesRow[] = Array.from(itemMap.values())
        .map((it) => ({
            name: it.name,
            category: it.category,
            categoryColor: getCategoryColor(it.category),
            quantitySold: it.quantitySold,
            revenue: Number(it.revenue.toFixed(2)),
            avgPrice: it.quantitySold > 0 ? Number((it.revenue / it.quantitySold).toFixed(2)) : 0,
            billCount: it.bills.size,
            sharePercent: totalItemRevenue > 0 ? Number(((it.revenue / totalItemRevenue) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => {
            const mult = sortDir === "asc" ? 1 : -1;
            if (sortBy === "name") return a.name.localeCompare(b.name) * mult;
            if (sortBy === "quantity") return (a.quantitySold - b.quantitySold) * mult;
            if (sortBy === "avgPrice") return (a.avgPrice - b.avgPrice) * mult;
            if (sortBy === "bills") return (a.billCount - b.billCount) * mult;
            return (a.revenue - b.revenue) * mult;
        });

    const paymentBreakdown: PaymentModeRow[] = Array.from(paymentMap.entries())
        .map(([paymentTypeKey, val]) => ({
            paymentType: paymentTypeKey,
            billCount: val.billCount,
            revenue: Number(val.revenue.toFixed(2)),
            sharePercent: totalPaymentRevenue > 0 ? Number(((val.revenue / totalPaymentRevenue) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue);

    const dailyTrend: DailyTrendRow[] = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateKey, val]) => ({
            dateKey,
            label: formatIstShortLabel(dateKey),
            billCount: val.billCount,
            itemsSold: val.itemsSold,
            revenue: Number(val.revenue.toFixed(2)),
        }));

    const topCustomers: TopCustomerRow[] = Array.from(customerMap.values())
        .sort((a, b) => b.totalSpent - a.totalSpent)
        .slice(0, 15)
        .map((c) => ({
            customerId: c.customerId,
            name: c.name,
            phoneNumber: c.phoneNumber,
            billCount: c.billCount,
            totalSpent: Number(c.totalSpent.toFixed(2)),
            lastPurchaseDate: getIstDateKey(c.lastDate),
        }));

    const availableCategories = Array.from(availableCatSet).sort((a, b) => a.localeCompare(b));

    return {
        appliedFilters: {
            datePreset,
            startDate: safeStartDate,
            endDate: safeEndDate,
            status,
            paymentType,
            category,
            search,
            sortBy,
            sortDir,
        },
        summary: {
            totalBills,
            activeBills,
            paidBills,
            unpaidBills,
            cancelledBills,
            netRevenue: Number(netRevenue.toFixed(2)),
            grossRevenue: Number(grossRevenue.toFixed(2)),
            paidRevenue: Number(paidRevenue.toFixed(2)),
            unpaidRevenue: Number(unpaidRevenue.toFixed(2)),
            cancelledRevenue: Number(cancelledRevenue.toFixed(2)),
            totalDiscount: Number(totalDiscount.toFixed(2)),
            totalItemsSold,
            uniqueItemsCount: itemBreakdown.length,
            avgOrderValue: activeBills > 0 ? Number((netRevenue / activeBills).toFixed(2)) : 0,
        },
        categoryBreakdown,
        itemBreakdown,
        paymentBreakdown,
        dailyTrend,
        topCustomers,
        availableCategories,
    };
}

