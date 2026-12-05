import dbConnect from "@/lib/mongoose";
import { auth } from "@/auth";
import { getEffectiveUserId } from "@/lib/auth-utils";
import { redirect } from "next/navigation";
import { getReportAnalytics } from "@/lib/services/ReportService";
import ReportClient from "@/components/ReportClient";

export const dynamic = "force-dynamic";

export default async function ReportPage({
    searchParams,
}: {
    searchParams: Promise<{
        datePreset?: string;
        startDate?: string;
        endDate?: string;
        status?: string;
        paymentType?: string;
        category?: string;
        search?: string;
        sortBy?: string;
        sortDir?: string;
    }>;
}) {
    await dbConnect();
    const session = await auth();
    const effectiveUserId = await getEffectiveUserId();
    if (!session?.user?.id || !effectiveUserId) {
        redirect("/login");
    }

    const params = await searchParams;

    const report = await getReportAnalytics({
        effectiveUserId,
        datePreset: params.datePreset,
        startDate: params.startDate,
        endDate: params.endDate,
        status: params.status,
        paymentType: params.paymentType,
        category: params.category,
        search: params.search,
        sortBy: params.sortBy,
        sortDir: params.sortDir,
    });

    return (
        <div className="space-y-6 pb-12">
            <div>
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
                    Business Report &amp; Analytics
                </h1>
                <p className="text-gray-500 text-sm mt-1">
                    Deep-dive sales analytics by item, category, payment mode, customer, and custom date ranges.
                </p>
            </div>
            <ReportClient report={report} />
        </div>
    );
}

