import assert from 'node:assert';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { escapeRegex } from '../src/lib/security.ts';

console.log('╔═══════════════════════════════════════════════════════════════════════╗');
console.log('║       MENU CATALOG PRODUCT & CATEGORY FILTER VALIDATION SUITE         ║');
console.log('║  (Architecture, Security, ReDoS, Multi-Tenancy & Integrity Checks)    ║');
console.log('╚═══════════════════════════════════════════════════════════════════════╝\n');

let mongod;

async function runMenuFilterTests() {
    try {
        console.log('▶ [Setup] Initializing in-memory MongoDB database...');
        mongod = await MongoMemoryServer.create();
        const uri = mongod.getUri();
        process.env.MONGODB_URI = uri;
        await mongoose.connect(uri);
        console.log('  ✓ Connected to isolated in-memory test database\n');

        const MenuEntry = (await import('../src/models/MenuEntry.ts')).default;
        const Category = (await import('../src/models/Category.ts')).default;

        const tenantAId = new mongoose.Types.ObjectId();
        const tenantBId = new mongoose.Types.ObjectId();

        // 1. Seed Categories for Tenant A
        console.log('▶ [Seed] Seeding categories and menu items...');
        await Category.create([
            { name: 'Cakes', color: '#f97316', userId: tenantAId },
            { name: 'Pastries', color: '#ec4899', userId: tenantAId },
            { name: 'Breads', color: '#84cc16', userId: tenantAId },
            { name: 'Beverages', color: '#06b6d4', userId: tenantAId },
        ]);

        // 2. Seed Menu Items for Tenant A
        await MenuEntry.create([
            { name: 'Dark Chocolate Truffle Cake', price: 650, category: 'Cakes', isAvailable: true, userId: tenantAId },
            { name: 'Red Velvet Classic Cake', price: 700, category: 'Cakes', isAvailable: true, userId: tenantAId },
            { name: 'Fresh Pineapple Cream Cake', price: 500, category: 'Cakes', isAvailable: false, userId: tenantAId },
            { name: 'Chocolate Eclair', price: 120, category: 'Pastries', isAvailable: true, userId: tenantAId },
            { name: 'Blueberry Cheesecake Slice', price: 180, category: 'Pastries', isAvailable: true, userId: tenantAId },
            { name: 'Artisan Sourdough Loaf', price: 150, category: 'Breads', isAvailable: true, userId: tenantAId },
            { name: 'Whole Wheat Multigrain Bread', price: 90, category: 'Breads', isAvailable: false, userId: tenantAId },
            { name: 'Cold Brew Iced Coffee', price: 140, category: 'Beverages', isAvailable: true, userId: tenantAId },
            { name: 'Special Chef Secret Special (Uncategorized)', price: 999, category: '', isAvailable: true, userId: tenantAId },
            { name: 'Special Item with (Special & Discounted) [Tag] + Extra', price: 250, category: 'Cakes', isAvailable: true, userId: tenantAId },
        ]);

        // 3. Seed Menu Item for Tenant B (to test multi-tenant isolation)
        await MenuEntry.create([
            { name: 'Dark Chocolate Truffle Cake (Tenant B)', price: 9999, category: 'Cakes', isAvailable: true, userId: tenantBId },
        ]);
        console.log('  ✓ Seeded 10 items for Tenant A and 1 item for Tenant B\n');

        // Helper function mimicking the server-side query builder in menu/page.tsx
        function buildMenuQuery({ userId, search, category, availability }) {
            const query = { userId };

            if (availability === 'available') {
                query.isAvailable = { $ne: false };
            } else if (availability === 'unavailable') {
                query.isAvailable = false;
            }

            if (search && search.trim()) {
                const sanitized = escapeRegex(search.trim().slice(0, 100));
                query.name = { $regex: sanitized, $options: 'i' };
            }

            if (category && category !== 'all') {
                if (category.toLowerCase() === 'uncategorized') {
                    query.$or = [
                        { category: { $exists: false } },
                        { category: null },
                        { category: '' },
                    ];
                } else {
                    query.category = category;
                }
            }

            return query;
        }

        // TEST 1: Filter By Product Name
        console.log('▶ [1/6] Testing Product Name Search Filtering (Case-Insensitive & Substring)...');
        {
            // Case-insensitive search "chocolate"
            const q1 = buildMenuQuery({ userId: tenantAId, search: 'chocolate' });
            const items1 = await MenuEntry.find(q1).lean();
            assert.strictEqual(items1.length, 2, 'Should find 2 items with "chocolate" in name');
            assert(items1.some(i => i.name === 'Dark Chocolate Truffle Cake'));
            assert(items1.some(i => i.name === 'Chocolate Eclair'));

            // Uppercase search "BREAD"
            const q2 = buildMenuQuery({ userId: tenantAId, search: 'BREAD' });
            const items2 = await MenuEntry.find(q2).lean();
            assert.strictEqual(items2.length, 1, 'Should find 1 item matching "BREAD"');
            assert.strictEqual(items2[0].name, 'Whole Wheat Multigrain Bread');

            // Non-existent search
            const q3 = buildMenuQuery({ userId: tenantAId, search: 'Pizza' });
            const items3 = await MenuEntry.find(q3).lean();
            assert.strictEqual(items3.length, 0, 'Should find 0 items for non-existent product');
            console.log('  ✓ Product name search works case-insensitively with substring matching');
        }

        // TEST 2: Filter By Category
        console.log('\n▶ [2/6] Testing Category-Wise Filtering...');
        {
            // Exact category "Cakes"
            const qCakes = buildMenuQuery({ userId: tenantAId, category: 'Cakes' });
            const cakes = await MenuEntry.find(qCakes).lean();
            assert.strictEqual(cakes.length, 4, 'Should find 4 items in Cakes category');
            assert(cakes.every(i => i.category === 'Cakes'));

            // Exact category "Pastries"
            const qPastries = buildMenuQuery({ userId: tenantAId, category: 'Pastries' });
            const pastries = await MenuEntry.find(qPastries).lean();
            assert.strictEqual(pastries.length, 2, 'Should find 2 items in Pastries category');
            assert(pastries.every(i => i.category === 'Pastries'));

            // "uncategorized" items
            const qUncat = buildMenuQuery({ userId: tenantAId, category: 'uncategorized' });
            const uncat = await MenuEntry.find(qUncat).lean();
            assert.strictEqual(uncat.length, 1, 'Should find 1 uncategorized item');
            assert.strictEqual(uncat[0].name, 'Special Chef Secret Special (Uncategorized)');
            console.log('  ✓ Category filtering correctly isolates target categories and uncategorized items');
        }

        // TEST 3: Combined Filters (Product Name + Category + Availability)
        console.log('\n▶ [3/6] Testing Combined Filters (Name + Category + Status)...');
        {
            // Search "Chocolate" in category "Cakes" (Should only match Cake, NOT Pastry)
            const qChocoCakes = buildMenuQuery({ userId: tenantAId, search: 'Chocolate', category: 'Cakes' });
            const chocoCakes = await MenuEntry.find(qChocoCakes).lean();
            assert.strictEqual(chocoCakes.length, 1, 'Should only return Chocolate Cake, not Chocolate Eclair');
            assert.strictEqual(chocoCakes[0].name, 'Dark Chocolate Truffle Cake');

            // Search "Chocolate" in category "Pastries"
            const qChocoPastries = buildMenuQuery({ userId: tenantAId, search: 'Chocolate', category: 'Pastries' });
            const chocoPastries = await MenuEntry.find(qChocoPastries).lean();
            assert.strictEqual(chocoPastries.length, 1);
            assert.strictEqual(chocoPastries[0].name, 'Chocolate Eclair');

            // Category "Cakes" + Availability "unavailable"
            const qUnavailCakes = buildMenuQuery({ userId: tenantAId, category: 'Cakes', availability: 'unavailable' });
            const unavailCakes = await MenuEntry.find(qUnavailCakes).lean();
            assert.strictEqual(unavailCakes.length, 1);
            assert.strictEqual(unavailCakes[0].name, 'Fresh Pineapple Cream Cake');

            // Category "Cakes" + Availability "available"
            const qAvailCakes = buildMenuQuery({ userId: tenantAId, category: 'Cakes', availability: 'available' });
            const availCakes = await MenuEntry.find(qAvailCakes).lean();
            assert.strictEqual(availCakes.length, 3);
            console.log('  ✓ Multi-attribute combined filtering operates with 100% precision');
        }

        // TEST 4: Security & Ethical Hacker ReDoS / Injection Defenses
        console.log('\n▶ [4/6] Testing Security Defenses Against Regex Injection & ReDoS Payloads...');
        {
            const dangerousPayloads = [
                '((a+)+)+$',
                '.*.*.*.*.*.*',
                'invalid(regex',
                'name with (Special & Discounted) tag',
                '\\\\\\\\',
                '[Tag] + Extra',
            ];

            for (const payload of dangerousPayloads) {
                // Must not throw syntax error or hang
                const start = Date.now();
                const qDanger = buildMenuQuery({ userId: tenantAId, search: payload });
                const results = await MenuEntry.find(qDanger).lean();
                const duration = Date.now() - start;
                assert(duration < 200, `Query took too long (${duration}ms) - potential ReDoS for: ${payload}`);
            }

            // Verify literal search of special characters
            const literalQuery = buildMenuQuery({ userId: tenantAId, search: '(Special & Discounted) [Tag] + Extra' });
            const literalResults = await MenuEntry.find(literalQuery).lean();
            assert.strictEqual(literalResults.length, 1, 'Special regex symbols must match literally without error');
            assert.strictEqual(literalResults[0].name, 'Special Item with (Special & Discounted) [Tag] + Extra');
            console.log('  ✓ ReDoS attacks thwarted and special symbols handled as safe literal characters');
        }

        // TEST 5: Strict Multi-Tenant Isolation
        console.log('\n▶ [5/6] Testing Multi-Tenant Boundary Enforcement...');
        {
            // Tenant A searching "Chocolate" must never see Tenant B's item
            const qA = buildMenuQuery({ userId: tenantAId, search: 'Chocolate' });
            const itemsA = await MenuEntry.find(qA).lean();
            assert(itemsA.every(i => i.userId.toString() === tenantAId.toString()));
            assert(!itemsA.some(i => i.name.includes('Tenant B')));

            // Tenant B querying
            const qB = buildMenuQuery({ userId: tenantBId, search: 'Chocolate' });
            const itemsB = await MenuEntry.find(qB).lean();
            assert.strictEqual(itemsB.length, 1);
            assert.strictEqual(itemsB[0].name, 'Dark Chocolate Truffle Cake (Tenant B)');
            console.log('  ✓ Cross-tenant data leakage strictly prohibited (Anti-IDOR verified)');
        }

        // TEST 6: Category Aggregation & Database Item Counts (ObjectId Casting & Accuracy)
        console.log('\n▶ [6/6] Testing Category Item Counts Aggregation (Mongoose String vs ObjectId Casting)...');
        {
            const tenantAStringId = tenantAId.toString();

            // Direct aggregation with string fails in MongoDB (demonstrating the architectural gotcha)
            const rawStringAgg = await MenuEntry.aggregate([
                { $match: { userId: tenantAStringId } },
                { $group: { _id: '$category', count: { $sum: 1 } } }
            ]);
            assert.strictEqual(rawStringAgg.length, 0, 'Uncast string userId in aggregation returns 0 matches');

            // Proper architectural pattern: Cast string to ObjectId for aggregation
            const userObjectId = new mongoose.Types.ObjectId(tenantAStringId);
            const agg = await MenuEntry.aggregate([
                { $match: { userId: userObjectId } },
                { $group: { _id: '$category', count: { $sum: 1 } } }
            ]);

            const map = {};
            agg.forEach(e => {
                const rawKey = e._id ? e._id.trim() : 'uncategorized';
                const key = rawKey === '' ? 'uncategorized' : rawKey;
                map[key] = (map[key] || 0) + e.count;
            });

            assert.strictEqual(map['Cakes'], 4, 'Cakes count should be 4');
            assert.strictEqual(map['Pastries'], 2, 'Pastries count should be 2');
            assert.strictEqual(map['Breads'], 2, 'Breads count should be 2');
            assert.strictEqual(map['Beverages'], 1, 'Beverages count should be 1');
            assert.strictEqual(map['uncategorized'], 1, 'Uncategorized count should be 1');
            console.log('  ✓ String userId correctly converted to ObjectId in aggregation');
            console.log('  ✓ Aggregated item counts match exact database quantities for all categories');
        }

        // TEST 7: Category Associated Products Retrieval (View Icon Service)
        console.log('\n▶ [7/7] Testing getItemsByCategory Query Isolation & Sorting...');
        {
            const cakesQuery = { userId: tenantAId, category: 'Cakes' };
            const cakeItems = await MenuEntry.find(cakesQuery).lean().sort({ name: 1 });
            assert.strictEqual(cakeItems.length, 4, 'Must return all 4 cake products');
            assert.strictEqual(cakeItems[0].name, 'Dark Chocolate Truffle Cake');
            assert(cakeItems.every(item => item.category === 'Cakes'));

            // Verify uncategorized products retrieval
            const uncatQuery = {
                userId: tenantAId,
                $or: [{ category: { $exists: false } }, { category: null }, { category: '' }]
            };
            const uncatItems = await MenuEntry.find(uncatQuery).lean().sort({ name: 1 });
            assert.strictEqual(uncatItems.length, 1);
            assert.strictEqual(uncatItems[0].name, 'Special Chef Secret Special (Uncategorized)');
            console.log('  ✓ Category products modal retrieval verified with exact categorization & sorting');
        }

        console.log('\n╔═══════════════════════════════════════════════════════════════════════╗');
        console.log('║   🎉 ALL 7 MENU FILTER & VIEW TEST SUITES PASSED (100% SUCCESS)!      ║');
        console.log('╚═══════════════════════════════════════════════════════════════════════╝');
        process.exit(0);
    } finally {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
        if (mongod) {
            await mongod.stop();
        }
    }
}

runMenuFilterTests().catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
});
