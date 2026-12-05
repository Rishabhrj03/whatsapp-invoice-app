import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getEffectiveUserId } from "@/lib/auth-utils";
import dbConnect from "@/lib/mongoose";
import Papa from "papaparse";
import { getReportAnalytics } from "@/lib/services/ReportService";

export const dynamic = "force-dynamic";

function sanitizeCsvCell(val: unknown): string | number {
    if (typeof val === "number") return val;
    const str = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(str)) {
        return `'${str}`;
    }
    return str;
}

export async function GET(request: Request) {
    try {
        const session = await auth();
        const effectiveUserId = await getEffectiveUserId();
        if (!session?.user?.id || !effectiveUserId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const type = searchParams.get("type") === "categories" ? "categories" : "items";

        await dbConnect();

        const report = await getReportAnalytics({
            effectiveUserId,
            datePreset: searchParams.get("datePreset") || undefined,
            startDate: searchParams.get("startDate") || undefined,
            endDate: searchParams.get("endDate") || undefined,
            status: searchParams.get("status") || undefined,
            paymentType: searchParams.get("paymentType") || undefined,
            category: searchParams.get("category") || undefined,
            search: searchParams.get("search") || undefined,
            sortBy: searchParams.get("sortBy") || undefined,
            sortDir: searchParams.get("sortDir") || undefined,
        });

        let csvData: Record<string, string | number>[];

        if (type === "categories") {
            csvData = report.categoryBreakdown.map((c) => ({
                Category: sanitizeCsvCell(c.category),
                "Unique Items": c.uniqueItems,
                "Quantity Sold": c.quantitySold,
                "Bills Count": c.billCount,
                "Total Revenue (INR)": c.revenue,
                "Share (%)": c.sharePercent,
            }));
        } else {
            csvData = report.itemBreakdown.map((it) => ({
                "Item Name": sanitizeCsvCell(it.name),
                Category: sanitizeCsvCell(it.category),
                "Quantity Sold": it.quantitySold,
                "Avg Unit Price (INR)": it.avgPrice,
                "Total Revenue (INR)": it.revenue,
                "Bills Count": it.billCount,
                "Share (%)": it.sharePercent,
            }));
        }

        const csvString = Papa.unparse(csvData);
        const presetTag = report.appliedFilters.datePreset;
        const filename = `report-${type}_${presetTag}_${new Date().toISOString().split("T")[0]}.csv`;

        return new NextResponse(csvString, {
            status: 200,
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        console.error("Report CSV export error:", error);
        return NextResponse.json({ error: "Failed to export report" }, { status: 500 });
    }
}

