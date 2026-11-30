import dbConnect from "@/lib/mongoose";
import mongoose from "mongoose";
import MenuEntry from "@/models/MenuEntry";
import Category from "@/models/Category";
import MenuClient from "@/components/MenuClient";
import { getEffectiveUserId } from "@/lib/auth-utils";
import { redirect } from "next/navigation";
import { escapeRegex } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function MenuPage({
    searchParams
}: {
    searchParams: Promise<{
        tab?: string;
        page?: string;
        search?: string;
        category?: string;
        availability?: string;
    }>
}) {
    await dbConnect();
    const effectiveUserId = await getEffectiveUserId();
    if (!effectiveUserId) {
        redirect("/login");
    }

    // Explicitly cast to ObjectId for aggregation pipeline and strict multi-tenancy
    const userObjectId = new mongoose.Types.ObjectId(effectiveUserId);

    const resolvedSearchParams = await searchParams;
    const tab = (resolvedSearchParams.tab as "items" | "categories") || "items";
    const availability = resolvedSearchParams.availability || "all";
    const search = (resolvedSearchParams.search || "").trim();
    const category = (resolvedSearchParams.category || "all").trim();
    const page = Math.max(1, parseInt(resolvedSearchParams.page || "1", 10));
    const limit = 10;
    const skip = (page - 1) * limit;

    // Build itemsQuery with strict multi-tenant isolation
    const itemsQuery: any = { userId: userObjectId };

    // 1. Availability filter
    if (availability === "available") {
        itemsQuery.isAvailable = { $ne: false };
    } else if (availability === "unavailable") {
        itemsQuery.isAvailable = false;
    }

    // 2. Product Name Search filter (Security: escapeRegex to mitigate ReDoS & Regex Injection, limit to 100 chars)
    if (search) {
        const sanitized = escapeRegex(search.slice(0, 100));
        itemsQuery.name = { $regex: sanitized, $options: "i" };
    }

    // 3. Category filter
    if (category && category !== "all") {
        if (category.toLowerCase() === "uncategorized") {
            itemsQuery.$or = [
                { category: { $exists: false } },
                { category: null },
                { category: "" },
            ];
        } else {
            itemsQuery.category = category;
        }
    }

    const catQuery = { userId: userObjectId };

    const itemsSkip = tab === "items" ? skip : 0;
    const catSkip = tab === "categories" ? skip : 0;

    // Execute queries in parallel for high performance
    const [
        menuItems,
        totalItems,
        categories,
        totalCategories,
        allCategories,
        categoryCountsAgg
    ] = await Promise.all([
        MenuEntry.find(itemsQuery).lean().sort({ createdAt: -1 }).skip(itemsSkip).limit(limit),
        MenuEntry.countDocuments(itemsQuery),
        Category.find(catQuery).lean().sort({ name: 1 }).skip(catSkip).limit(limit),
        Category.countDocuments(catQuery),
        Category.find(catQuery).select("name color").lean().sort({ name: 1 }),
        MenuEntry.aggregate([
            { $match: { userId: userObjectId } },
            { $group: { _id: "$category", count: { $sum: 1 } } }
        ])
    ]);

    // Build category item counts map (accurate across entire database)
    const categoryCounts: Record<string, number> = {};
    categoryCountsAgg.forEach((entry: { _id: string | null; count: number }) => {
        const rawKey = entry._id ? entry._id.trim() : "uncategorized";
        const key = rawKey === "" ? "uncategorized" : rawKey;
        categoryCounts[key] = (categoryCounts[key] || 0) + entry.count;
    });

    return (
        <MenuClient
            initialMenuItems={JSON.parse(JSON.stringify(menuItems))}
            initialCategories={JSON.parse(JSON.stringify(categories))}
            allCategories={JSON.parse(JSON.stringify(allCategories))}
            categoryCounts={categoryCounts}
            initialTab={tab}
            initialSearch={search}
            initialCategory={category}
            initialAvailability={availability}
            currentPage={page}
            totalItemPages={Math.ceil(totalItems / limit) || 1}
            totalCategoryPages={Math.ceil(totalCategories / limit) || 1}
            totalItemsCount={totalItems}
        />
    );
}
