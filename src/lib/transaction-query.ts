import mongoose from "mongoose";
import Customer from "@/models/Customer";
import Invoice from "@/models/Invoice";
import { escapeRegex } from "@/lib/security";

export interface TransactionSummary {
    totalCount: number;
    totalSum: number;
    netSum: number;
    paidCount: number;
    paidSum: number;
    unpaidCount: number;
    unpaidSum: number;
    cancelledCount: number;
    cancelledSum: number;
}

export interface TransactionFilterParams {
    effectiveUserId: string;
    search?: string;
    datePreset?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
}

/**
 * Builds a standardized MongoDB query for transactions based on search, date, and status filter parameters.
 * Shared between TransactionsPage and ExportCsvRoute for 100% filter parity.
 */
export async function buildTransactionFilterQuery(params: TransactionFilterParams) {
    const { effectiveUserId, search = "", datePreset, startDate, endDate, status } = params;

    const query: any = { userId: effectiveUserId };
    const andConditions: any[] = [];

    // 1. STATUS FILTER LOGIC
    if (status && status !== "all") {
        const normStatus = status.toLowerCase();
        if (normStatus === "paid") {
            // Legacy records have 'Sent', null, or missing status for completed POS sales
            andConditions.push({
                $or: [
                    { status: { $in: ["Paid", "Sent", null] } },
                    { status: { $exists: false } }
                ]
            });
        } else if (normStatus === "unpaid") {
            andConditions.push({ status: "Unpaid" });
        } else if (normStatus === "cancelled") {
            andConditions.push({ status: "Cancelled" });
        }
    }

    // 2. DATE FILTER LOGIC
    let dateStart: Date | null = null;
    let dateEnd: Date | null = null;

    const now = new Date();
    // Helper to get local date parts in Indian Standard Time (Asia/Kolkata)
    const getIstParts = (d: Date) => {
        const parts = new Intl.DateTimeFormat('en-CA', { 
            timeZone: 'Asia/Kolkata', 
            year: 'numeric', 
            month: '2-digit', 
            day: '2-digit' 
        }).format(d).split('-');
        return { year: parts[0], month: parts[1], day: parts[2] };
    };

    const effectivePreset = datePreset || (startDate || endDate ? "custom" : "all");

    if (effectivePreset === 'today') {
        const ist = getIstParts(now);
        dateStart = new Date(`${ist.year}-${ist.month}-${ist.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${ist.year}-${ist.month}-${ist.day}T23:59:59.999+05:30`);
    } else if (effectivePreset === 'yesterday') {
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const ist = getIstParts(yesterday);
        dateStart = new Date(`${ist.year}-${ist.month}-${ist.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${ist.year}-${ist.month}-${ist.day}T23:59:59.999+05:30`);
    } else if (effectivePreset === 'week') {
        const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
        const istStart = getIstParts(weekAgo);
        const istEnd = getIstParts(now);
        dateStart = new Date(`${istStart.year}-${istStart.month}-${istStart.day}T00:00:00.000+05:30`);
        dateEnd = new Date(`${istEnd.year}-${istEnd.month}-${istEnd.day}T23:59:59.999+05:30`);
    } else if (effectivePreset === 'month') {
        const istNow = getIstParts(now);
        dateStart = new Date(`${istNow.year}-${istNow.month}-01T00:00:00.000+05:30`);
        dateEnd = new Date(`${istNow.year}-${istNow.month}-${istNow.day}T23:59:59.999+05:30`);
    } else if (startDate || endDate) {
        if (startDate) {
            dateStart = new Date(`${startDate}T00:00:00.000+05:30`);
        }
        if (endDate) {
            dateEnd = new Date(`${endDate}T23:59:59.999+05:30`);
        }
    }

    if (dateStart || dateEnd) {
        const dateRange: any = {};
        if (dateStart) dateRange.$gte = dateStart;
        if (dateEnd) dateRange.$lte = dateEnd;

        andConditions.push({
            $or: [
                { date: dateRange },
                { createdAt: dateRange }
            ]
        });
    }

    // 3. SEARCH FILTER LOGIC (Customer Name, Phone, Guest, Bill ID, Payment Mode, Status)
    const trimmedSearch = search.trim();
    if (trimmedSearch) {
        const safeSearch = escapeRegex(trimmedSearch);
        const cleanDigits = trimmedSearch.replace(/\D/g, "");

        // Build customer query matching Name or Phone (substring match, case-insensitive)
        const customerOr: any[] = [
            { name: { $regex: safeSearch, $options: "i" } },
            { phoneNumber: { $regex: safeSearch, $options: "i" } }
        ];

        if (cleanDigits && cleanDigits.length >= 3) {
            customerOr.push({ phoneNumber: { $regex: escapeRegex(cleanDigits), $options: "i" } });
            if (cleanDigits.length === 10) {
                customerOr.push({ phoneNumber: { $regex: `91${cleanDigits}`, $options: "i" } });
            } else if (cleanDigits.length === 12 && cleanDigits.startsWith("91")) {
                customerOr.push({ phoneNumber: { $regex: cleanDigits.slice(2), $options: "i" } });
            }
        }

        const matchingCustomers = await Customer.find({
            userId: effectiveUserId,
            $or: customerOr
        }).select("_id").lean();

        const customerIds = matchingCustomers.map((c: any) => c._id);
        const searchOrConditions: any[] = [];

        if (customerIds.length > 0) {
            searchOrConditions.push({ customer: { $in: customerIds } });
        }

        if ("guest".includes(trimmedSearch.toLowerCase())) {
            searchOrConditions.push({ customer: { $exists: false } });
            searchOrConditions.push({ customer: null });
        }

        if (mongoose.Types.ObjectId.isValid(trimmedSearch)) {
            searchOrConditions.push({ _id: new mongoose.Types.ObjectId(trimmedSearch) });
        }

        if (['cash', 'card', 'upi'].includes(trimmedSearch.toLowerCase())) {
            searchOrConditions.push({ paymentType: { $regex: `^${safeSearch}$`, $options: "i" } });
        }

        if (['paid', 'unpaid', 'cancelled'].includes(trimmedSearch.toLowerCase())) {
            if (trimmedSearch.toLowerCase() === 'paid') {
                searchOrConditions.push({ status: { $in: ['Paid', 'Sent', null] } });
            } else if (trimmedSearch.toLowerCase() === 'unpaid') {
                searchOrConditions.push({ status: 'Unpaid' });
            } else if (trimmedSearch.toLowerCase() === 'cancelled') {
                searchOrConditions.push({ status: 'Cancelled' });
            }
        }

        if (searchOrConditions.length > 0) {
            andConditions.push({ $or: searchOrConditions });
        } else {
            // No matching customer, guest, or ID found -> 0 results
            andConditions.push({ customer: { $in: [] } });
        }
    }

    if (andConditions.length > 0) {
        query.$and = andConditions;
    }

    return query;
}

/**
 * Computes exact count and sum totals (including Paid / Unpaid / Cancelled breakdown)
 * for any query returned by `buildTransactionFilterQuery`.
 * Casts string userId to ObjectId because MongoDB aggregate `$match` does not auto-cast.
 */
export async function getTransactionSummary(
    query: Record<string, any>,
    effectiveUserId: string
): Promise<TransactionSummary> {
    const empty: TransactionSummary = {
        totalCount: 0,
        totalSum: 0,
        netSum: 0,
        paidCount: 0,
        paidSum: 0,
        unpaidCount: 0,
        unpaidSum: 0,
        cancelledCount: 0,
        cancelledSum: 0,
    };

    if (!effectiveUserId || !mongoose.Types.ObjectId.isValid(effectiveUserId)) {
        return empty;
    }

    const aggMatch = {
        ...query,
        userId: new mongoose.Types.ObjectId(effectiveUserId),
    };

    const result = await Invoice.aggregate([
        { $match: aggMatch },
        {
            $group: {
                _id: null,
                totalCount: { $sum: 1 },
                totalSum: { $sum: { $ifNull: ["$totalAmount", 0] } },
                paidSum: {
                    $sum: {
                        $cond: [
                            { $or: [{ $in: ["$status", ["Paid", "Sent", null]] }, { $not: ["$status"] }] },
                            { $ifNull: ["$totalAmount", 0] },
                            0,
                        ],
                    },
                },
                unpaidSum: {
                    $sum: {
                        $cond: [{ $eq: ["$status", "Unpaid"] }, { $ifNull: ["$totalAmount", 0] }, 0],
                    },
                },
                cancelledSum: {
                    $sum: {
                        $cond: [{ $eq: ["$status", "Cancelled"] }, { $ifNull: ["$totalAmount", 0] }, 0],
                    },
                },
                paidCount: {
                    $sum: {
                        $cond: [
                            { $or: [{ $in: ["$status", ["Paid", "Sent", null]] }, { $not: ["$status"] }] },
                            1,
                            0,
                        ],
                    },
                },
                unpaidCount: {
                    $sum: { $cond: [{ $eq: ["$status", "Unpaid"] }, 1, 0] },
                },
                cancelledCount: {
                    $sum: { $cond: [{ $eq: ["$status", "Cancelled"] }, 1, 0] },
                },
            },
        },
    ]);

    if (!result || result.length === 0) {
        return empty;
    }

    const row = result[0];
    const totalSum = Number((row.totalSum || 0).toFixed(2));
    const cancelledSum = Number((row.cancelledSum || 0).toFixed(2));

    return {
        totalCount: row.totalCount || 0,
        totalSum,
        netSum: Number((totalSum - cancelledSum).toFixed(2)),
        paidCount: row.paidCount || 0,
        paidSum: Number((row.paidSum || 0).toFixed(2)),
        unpaidCount: row.unpaidCount || 0,
        unpaidSum: Number((row.unpaidSum || 0).toFixed(2)),
        cancelledCount: row.cancelledCount || 0,
        cancelledSum,
    };
}
