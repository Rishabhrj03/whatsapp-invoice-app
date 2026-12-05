import assert from "node:assert";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

console.log("╔═══════════════════════════════════════════════════════════════════════╗");
console.log("║   TRANSACTION SUMMARY & BUSINESS REPORT ANALYTICS VALIDATION SUITE    ║");
console.log("║  (Architecture, Security, ReDoS, Multi-Tenancy, IST Dates & Accuracy) ║");
console.log("╚═══════════════════════════════════════════════════════════════════════╝\n");

let mongod;

async function runTests() {
    try {
        console.log("▶ [Setup] Initializing in-memory MongoDB...");
        mongod = await MongoMemoryServer.create();
        const uri = mongod.getUri();
        process.env.MONGODB_URI = uri;
        await mongoose.connect(uri);

        const Invoice = (await import("../src/models/Invoice.ts")).default;
        const Customer = (await import("../src/models/Customer.ts")).default;
        const MenuEntry = (await import("../src/models/MenuEntry.ts")).default;
        const Category = (await import("../src/models/Category.ts")).default;
        const { buildTransactionFilterQuery, getTransactionSummary } = await import(
            "../src/lib/transaction-query.ts"
        );
        const { getReportAnalytics } = await import("../src/lib/services/ReportService.ts");

        const tenantAId = new mongoose.Types.ObjectId();
        const tenantBId = new mongoose.Types.ObjectId();

        // Seed Categories
        await Category.create([
            { name: "Cakes", color: "#f97316", userId: tenantAId },
            { name: "Beverages", color: "#06b6d4", userId: tenantAId },
            { name: "SecretB", color: "#000000", userId: tenantBId },
        ]);

        // Seed Menu Entries
        const [cakeMenu, coffeeMenu] = await MenuEntry.create([
            { name: "Chocolate Truffle Cake", price: 500, category: "Cakes", userId: tenantAId },
            { name: "Cold Brew Coffee", price: 150, category: "Beverages", userId: tenantAId },
            { name: "Tenant B Special", price: 9999, category: "SecretB", userId: tenantBId },
        ]);

        // Seed Customers
        const [custRahul, custPriya] = await Customer.create([
            { name: "Rahul Sharma", phoneNumber: "+919876543210", userId: tenantAId },
            { name: "Priya Verma", phoneNumber: "+919123456780", userId: tenantAId },
        ]);
        const [custTenantB] = await Customer.create([
            { name: "Tenant B Customer", phoneNumber: "+919000000000", userId: tenantBId },
        ]);

        const now = new Date();
        const daysAgo = (n) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

        // Seed Invoices for Tenant A across different dates, statuses, and payment modes:
        // 1. Today, Paid, UPI: 2x Chocolate Truffle Cake (1000) + 1x Cold Brew Coffee (150) = 1150
        await Invoice.create({
            userId: tenantAId,
            customer: custRahul._id,
            items: [
                { menuEntryId: cakeMenu._id, name: "Chocolate Truffle Cake", price: 500, quantity: 2 },
                { menuEntryId: coffeeMenu._id, name: "Cold Brew Coffee", price: 150, quantity: 1 },
            ],
            totalAmount: 1150,
            discountAmount: 0,
            paymentType: "UPI",
            status: "Paid",
            date: now,
            createdAt: now,
        });

        // 2. 10 days ago, Unpaid, Cash: 1x Chocolate Truffle Cake (500) - 50 discount = 450
        await Invoice.create({
            userId: tenantAId,
            customer: custPriya._id,
            items: [{ menuEntryId: cakeMenu._id, name: "Chocolate Truffle Cake", price: 500, quantity: 1 }],
            totalAmount: 450,
            discountAmount: 50,
            paymentType: "Cash",
            status: "Unpaid",
            date: daysAgo(10),
            createdAt: daysAgo(10),
        });

        // 3. 20 days ago, Paid (legacy 'Sent'), Card: 3x Cold Brew Coffee (450) + 1x Custom Candle (100, uncategorized) = 550
        await Invoice.create({
            userId: tenantAId,
            customer: custRahul._id,
            items: [
                { menuEntryId: coffeeMenu._id, name: "Cold Brew Coffee", price: 150, quantity: 3 },
                { name: "Birthday Candle", price: 100, quantity: 1 },
            ],
            totalAmount: 550,
            discountAmount: 0,
            paymentType: "Card",
            status: "Sent",
            date: daysAgo(20),
            createdAt: daysAgo(20),
        });

        // 4. 5 days ago, Cancelled, Cash: 1x Chocolate Truffle Cake (500) -> excluded from net revenue!
        await Invoice.create({
            userId: tenantAId,
            customer: custPriya._id,
            items: [{ menuEntryId: cakeMenu._id, name: "Chocolate Truffle Cake", price: 500, quantity: 1 }],
            totalAmount: 500,
            paymentType: "Cash",
            status: "Cancelled",
            date: daysAgo(5),
            createdAt: daysAgo(5),
        });

        // 5. 45 days ago, Paid, Cash: 1x Cold Brew Coffee (150) -> outside 30d window, inside all-time
        await Invoice.create({
            userId: tenantAId,
            items: [{ name: "Cold Brew Coffee", price: 150, quantity: 1 }], // fallback by name!
            totalAmount: 150,
            paymentType: "Cash",
            status: "Paid",
            date: daysAgo(45),
            createdAt: daysAgo(45),
        });

        // Seed Invoice for Tenant B (must NEVER leak!)
        await Invoice.create({
            userId: tenantBId,
            customer: custTenantB._id,
            items: [{ name: "Tenant B Special", price: 9999, quantity: 2 }],
            totalAmount: 19998,
            paymentType: "UPI",
            status: "Paid",
            date: now,
            createdAt: now,
        });

        console.log("  ✓ Seeded multi-tenant invoices, items, categories, and customers\n");

        // ── TEST 1: Transaction Summary (All Time) ──
        console.log("▶ [1/7] Testing Transaction Count & Sum (All Time)...");
        const allQuery = await buildTransactionFilterQuery({ effectiveUserId: tenantAId.toString() });
        const allSummary = await getTransactionSummary(allQuery, tenantAId.toString());
        assert.strictEqual(allSummary.totalCount, 5, "All-time count should be 5");
        assert.strictEqual(allSummary.totalSum, 2800, "All-time gross sum should be 2800");
        assert.strictEqual(allSummary.netSum, 2300, "All-time net sum (excl Cancelled 500) should be 2300");
        assert.strictEqual(allSummary.paidCount, 3, "Paid count (incl legacy Sent) should be 3");
        assert.strictEqual(allSummary.paidSum, 1850, "Paid sum should be 1850");
        assert.strictEqual(allSummary.unpaidCount, 1, "Unpaid count should be 1");
        assert.strictEqual(allSummary.unpaidSum, 450, "Unpaid sum should be 450");
        assert.strictEqual(allSummary.cancelledCount, 1, "Cancelled count should be 1");
        assert.strictEqual(allSummary.cancelledSum, 500, "Cancelled sum should be 500");
        console.log("  ✓ All-time transaction count, sum, netSum, and status breakdowns exact");

        // ── TEST 2: Transaction Summary with Filters (Today, Status, Search) ──
        console.log("▶ [2/7] Testing Transaction Count & Sum with Filters...");
        const todayQuery = await buildTransactionFilterQuery({
            effectiveUserId: tenantAId.toString(),
            datePreset: "today",
        });
        const todaySummary = await getTransactionSummary(todayQuery, tenantAId.toString());
        assert.strictEqual(todaySummary.totalCount, 1, "Today count should be 1");
        assert.strictEqual(todaySummary.totalSum, 1150, "Today sum should be 1150");

        const searchRahulQuery = await buildTransactionFilterQuery({
            effectiveUserId: tenantAId.toString(),
            search: "Rahul",
        });
        const rahulSummary = await getTransactionSummary(searchRahulQuery, tenantAId.toString());
        assert.strictEqual(rahulSummary.totalCount, 2, "Rahul bills count should be 2");
        assert.strictEqual(rahulSummary.totalSum, 1700, "Rahul bills sum should be 1700");

        const unpaidQuery = await buildTransactionFilterQuery({
            effectiveUserId: tenantAId.toString(),
            status: "unpaid",
        });
        const unpaidSummary = await getTransactionSummary(unpaidQuery, tenantAId.toString());
        assert.strictEqual(unpaidSummary.totalCount, 1);
        assert.strictEqual(unpaidSummary.totalSum, 450);
        console.log("  ✓ Filtered transaction count & sum match 100% across date, search, and status");

        // ── TEST 3: Report Analytics (Last 15 Days vs Last 30 Days) ──
        console.log("▶ [3/7] Testing Report Analytics for Last 15 Days & Last 30 Days...");
        const report15d = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "15d",
        });
        // In last 15d: #1 (today, Paid 1150), #2 (10d ago, Unpaid 450), #4 (5d ago, Cancelled 500)
        assert.strictEqual(report15d.summary.totalBills, 3, "15d totalBills should be 3");
        assert.strictEqual(report15d.summary.activeBills, 2, "15d activeBills should be 2");
        assert.strictEqual(report15d.summary.netRevenue, 1600, "15d netRevenue should be 1600");
        assert.strictEqual(report15d.summary.totalItemsSold, 4, "15d items sold should be 4 (3 Cakes + 1 Coffee)");

        const report30d = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "30d",
        });
        // In last 30d: #1, #2, #3 (20d ago, Sent 550), #4 (Cancelled 500)
        assert.strictEqual(report30d.summary.totalBills, 4, "30d totalBills should be 4");
        assert.strictEqual(report30d.summary.activeBills, 3, "30d activeBills should be 3");
        assert.strictEqual(report30d.summary.netRevenue, 2150, "30d netRevenue should be 2150");
        assert.strictEqual(report30d.summary.totalItemsSold, 8, "30d items sold should be 8");
        console.log("  ✓ Last 15 Days & Last 30 Days windows accurate");

        // ── TEST 4: Category-wise & Item-wise Sales Breakdown + Name Fallback ──
        console.log("▶ [4/7] Testing Category & Item Breakdown (incl. Uncategorized & Name Fallback)...");
        const reportAll = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "all",
        });
        const catMap = Object.fromEntries(reportAll.categoryBreakdown.map((c) => [c.category, c]));
        assert.strictEqual(catMap["Cakes"].quantitySold, 3, "Cakes qty should be 3 (excl cancelled)");
        assert.strictEqual(catMap["Cakes"].revenue, 1500, "Cakes item revenue should be 1500");
        assert.strictEqual(catMap["Beverages"].quantitySold, 5, "Beverages qty should be 5 (1+3+1 name fallback)");
        assert.strictEqual(catMap["Beverages"].revenue, 750, "Beverages revenue should be 750");
        assert.strictEqual(catMap["Uncategorized"].quantitySold, 1, "Uncategorized qty should be 1");
        assert.strictEqual(catMap["Uncategorized"].revenue, 100, "Uncategorized revenue should be 100");
        console.log("  ✓ Category & item aggregations exact including name-fallback & uncategorized");

        // ── TEST 5: Category Filter & Item Search ──
        console.log("▶ [5/7] Testing Category Filter & Item Search...");
        const cakesOnly = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "30d",
            category: "Cakes",
        });
        assert.strictEqual(cakesOnly.itemBreakdown.length, 1);
        assert.strictEqual(cakesOnly.itemBreakdown[0].name, "Chocolate Truffle Cake");
        assert.strictEqual(cakesOnly.itemBreakdown[0].quantitySold, 3);
        assert.strictEqual(cakesOnly.summary.netRevenue, 1500);

        const candleSearch = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "all",
            search: "Candle",
        });
        assert.strictEqual(candleSearch.itemBreakdown.length, 1);
        assert.strictEqual(candleSearch.itemBreakdown[0].name, "Birthday Candle");
        assert.strictEqual(candleSearch.summary.netRevenue, 100);
        console.log("  ✓ Category filter and item search isolate target items & revenues");

        // ── TEST 6: Security — ReDoS, Malformed Inputs & Multi-Tenancy ──
        console.log("▶ [6/7] Testing Security (ReDoS, Malformed Inputs, Multi-Tenant Isolation)...");
        const redosReport = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "all",
            search: "(a+)+$[invalid\\regex",
        });
        assert.strictEqual(redosReport.summary.totalBills, 0, "ReDoS payload safely escaped with 0 matches");

        const badIdSummary = await getTransactionSummary({}, "not-an-object-id");
        assert.strictEqual(badIdSummary.totalCount, 0);

        const badIdReport = await getReportAnalytics({
            effectiveUserId: "not-an-object-id",
            startDate: "invalid-date",
        });
        assert.strictEqual(badIdReport.summary.totalBills, 0);

        // Ensure Tenant B's 19,998 INR invoice and "SecretB" category never appear in Tenant A
        assert.strictEqual(
            reportAll.availableCategories.includes("SecretB"),
            false,
            "Tenant B category must not leak to Tenant A"
        );
        assert.strictEqual(
            reportAll.itemBreakdown.some((i) => i.name.includes("Tenant B")),
            false,
            "Tenant B item must not leak to Tenant A"
        );
        console.log("  ✓ Security, ReDoS protection, input validation & multi-tenancy verified");

        // ── TEST 7: Payment Split & Sorting ──
        console.log("▶ [7/7] Testing Payment Mode Split & Item Sorting...");
        const payMap = Object.fromEntries(reportAll.paymentBreakdown.map((p) => [p.paymentType, p]));
        assert.strictEqual(payMap["UPI"].revenue, 1150);
        assert.strictEqual(payMap["Cash"].revenue, 600); // 450 unpaid + 150 paid (500 cancelled excluded)
        assert.strictEqual(payMap["Card"].revenue, 550);

        const sortedByNameAsc = await getReportAnalytics({
            effectiveUserId: tenantAId.toString(),
            datePreset: "all",
            sortBy: "name",
            sortDir: "asc",
        });
        assert.strictEqual(sortedByNameAsc.itemBreakdown[0].name, "Birthday Candle");
        console.log("  ✓ Payment mode split & sorting verified\n");

        console.log("╔═══════════════════════════════════════════════════════════════════════╗");
        console.log("║  🎉 ALL 7 TRANSACTION SUMMARY & REPORT ANALYTICS TESTS PASSED (100%)! ║");
        console.log("╚═══════════════════════════════════════════════════════════════════════╝");
    } finally {
        await mongoose.disconnect();
        if (mongod) await mongod.stop();
    }
}

runTests().catch((err) => {
    console.error("❌ TEST FAILED:", err);
    process.exit(1);
});

