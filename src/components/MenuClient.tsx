"use client";

import { useState, useRef, useEffect } from "react";
import { createMenuEntry, deleteMenuEntry, importMenuItemsFromCSV, deleteMultipleMenuEntries, updateMenuEntry, toggleMenuItemAvailability, bulkUpdateMenuItemAvailability } from "@/app/actions/menu";
import { deleteCategory, updateCategory } from "@/app/actions/category";
import { 
    Trash2, 
    PlusCircle, 
    Tag, 
    IndianRupee, 
    FileText, 
    LayoutGrid, 
    CheckCircle2, 
    ArrowLeft, 
    Upload, 
    FileUp, 
    Loader2, 
    Pencil, 
    CopyPlus, 
    Eye, 
    EyeOff,
    Search,
    X,
    RotateCcw,
    ChevronDown,
    Filter
} from "lucide-react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import ConfirmModal from "./ConfirmModal";
import CSVMappingModal from "./CSVMappingModal";
import CreateCategoryModal from "./CreateCategoryModal";
import CategoryProductsModal from "./CategoryProductsModal";
import Pagination from "./Pagination";

interface MenuClientProps {
    initialMenuItems: any[];
    initialCategories?: any[];
    allCategories?: any[];
    categoryCounts?: Record<string, number>;
    initialTab: "items" | "categories";
    initialSearch?: string;
    initialCategory?: string;
    initialAvailability?: string;
    currentPage: number;
    totalItemPages: number;
    totalCategoryPages: number;
    totalItemsCount?: number;
}

export default function MenuClient({ 
    initialMenuItems, 
    initialCategories = [], 
    allCategories = [],
    categoryCounts = {},
    initialTab, 
    initialSearch = "",
    initialCategory = "all",
    initialAvailability = "all", 
    currentPage, 
    totalItemPages, 
    totalCategoryPages,
    totalItemsCount
}: MenuClientProps) {
    const [menuItems, setMenuItems] = useState(initialMenuItems);
    const [categories, setCategories] = useState(initialCategories);
    const [activeTab, setActiveTab] = useState<"items" | "categories">(initialTab);
    const [searchQuery, setSearchQuery] = useState(initialSearch || "");
    const [selectedCategory, setSelectedCategory] = useState(initialCategory || "all");
    const [availabilityFilter, setAvailabilityFilter] = useState<string>(initialAvailability || "all");
    const [view, setView] = useState<"list" | "add" | "edit">("list");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: string }>({ isOpen: false, id: "" });
    const [csvData, setCsvData] = useState<{ headers: string[]; rows: string[][] } | null>(null);
    const [isMappingModalOpen, setIsMappingModalOpen] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<any>(null);
    const [prefillItem, setPrefillItem] = useState<any>(null);
    const [editingCategory, setEditingCategory] = useState<any>(null);
    const [deleteCategoryModal, setDeleteCategoryModal] = useState<{ isOpen: boolean; id: string }>({ isOpen: false, id: "" });
    const [viewingCategory, setViewingCategory] = useState<any>(null);
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const formRef = useRef<HTMLFormElement>(null);
    const isFirstSearchRender = useRef(true);

    const handleViewCategoryInCatalog = (categoryName: string) => {
        setSelectedCategory(categoryName);
        applyFilters(undefined, categoryName, undefined);
    };

    const handleAddItemWithCategory = (categoryName: string) => {
        setView("add");
        setPrefillItem(null);
        setEditingItem(null);
        setTimeout(() => {
            if (formRef.current) {
                const catSelect = formRef.current.elements.namedItem("category") as HTMLSelectElement;
                if (catSelect) catSelect.value = categoryName;
            }
        }, 50);
    };

    // Resilient category item count lookup from entire database aggregation
    const getCategoryItemCount = (categoryName: string): number => {
        if (!categoryCounts) return 0;
        if (categoryCounts[categoryName] !== undefined) return categoryCounts[categoryName];
        const trimmed = (categoryName || "").trim();
        if (categoryCounts[trimmed] !== undefined) return categoryCounts[trimmed];
        const lower = trimmed.toLowerCase();
        for (const [key, val] of Object.entries(categoryCounts)) {
            if (key.trim().toLowerCase() === lower) return val;
        }
        return 0;
    };

    // Synchronize client state when page or tab props change from server router navigation
    useEffect(() => {
        setMenuItems(initialMenuItems);
        setSelectedIds([]);
    }, [initialMenuItems]);

    useEffect(() => {
        setCategories(initialCategories);
    }, [initialCategories]);

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    useEffect(() => {
        setSearchQuery(initialSearch || "");
    }, [initialSearch]);

    useEffect(() => {
        setSelectedCategory(initialCategory || "all");
    }, [initialCategory]);

    useEffect(() => {
        setAvailabilityFilter(initialAvailability || "all");
    }, [initialAvailability]);

    // Apply combined filters to URL
    const applyFilters = (newSearch?: string, newCat?: string, newAvail?: string) => {
        const searchVal = newSearch !== undefined ? newSearch : searchQuery;
        const catVal = newCat !== undefined ? newCat : selectedCategory;
        const availVal = newAvail !== undefined ? newAvail : availabilityFilter;

        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", "items");
        params.set("page", "1");

        if (searchVal.trim()) {
            params.set("search", searchVal.trim());
        } else {
            params.delete("search");
        }

        if (catVal && catVal !== "all") {
            params.set("category", catVal);
        } else {
            params.delete("category");
        }

        if (availVal && availVal !== "all") {
            params.set("availability", availVal);
        } else {
            params.delete("availability");
        }

        router.push(`${pathname}?${params.toString()}`);
    };

    // Debounced search when user types in product name input
    useEffect(() => {
        if (isFirstSearchRender.current) {
            isFirstSearchRender.current = false;
            return;
        }

        const timer = setTimeout(() => {
            if (searchQuery.trim() !== (initialSearch || "").trim()) {
                applyFilters(searchQuery, selectedCategory, availabilityFilter);
            }
        }, 350);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchQuery]);

    const handleClearFilters = () => {
        setSearchQuery("");
        setSelectedCategory("all");
        setAvailabilityFilter("all");
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", "items");
        params.set("page", "1");
        params.delete("search");
        params.delete("category");
        params.delete("availability");
        router.push(`${pathname}?${params.toString()}`);
    };

    const hasActiveFilters = Boolean(
        searchQuery.trim() ||
        (selectedCategory && selectedCategory !== "all") ||
        (availabilityFilter && availabilityFilter !== "all")
    );

    const handleTabChange = (newTab: "items" | "categories") => {
        setActiveTab(newTab);
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", newTab);
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handlePageChange = (newPage: number) => {
        setSelectedIds([]);
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", activeTab);
        params.set("page", newPage.toString());
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleAvailabilityFilter = (status: string) => {
        setAvailabilityFilter(status);
        applyFilters(searchQuery, selectedCategory, status);
    };

    const handleCategoryFilter = (catName: string) => {
        setSelectedCategory(catName);
        applyFilters(searchQuery, catName, availabilityFilter);
    };

    const handleToggleAvailability = async (item: any) => {
        const newStatus = item.isAvailable === false ? true : false;
        // Optimistic update
        setMenuItems(prev => prev.map(m => m._id === item._id ? { ...m, isAvailable: newStatus } : m));
        try {
            const res = await toggleMenuItemAvailability(item._id.toString(), newStatus);
            if (!res.success) {
                // Revert optimistic update
                setMenuItems(prev => prev.map(m => m._id === item._id ? { ...m, isAvailable: !newStatus } : m));
                alert(res.error || "Failed to update item availability");
            } else {
                router.refresh();
            }
        } catch (err) {
            setMenuItems(prev => prev.map(m => m._id === item._id ? { ...m, isAvailable: !newStatus } : m));
            alert("Network error updating item availability");
        }
    };

    const handleBulkToggleAvailability = async (targetStatus: boolean) => {
        if (selectedIds.length === 0) return;
        setLoading(true);
        try {
            const res = await bulkUpdateMenuItemAvailability(selectedIds, targetStatus);
            if (res.success) {
                setMenuItems(prev => prev.map(m => selectedIds.includes(m._id.toString()) ? { ...m, isAvailable: targetStatus } : m));
                setSelectedIds([]);
                router.refresh();
            } else {
                alert(res.error || "Failed to update selected items");
            }
        } catch (err) {
            alert("Network error updating items");
        }
        setLoading(false);
    };

    const handleAddFromScratch = () => {
        setEditingItem(null);
        setPrefillItem(null);
        setView("add");
        if (formRef.current) formRef.current.reset();
    };

    const handleAppendAfter = (item: any) => {
        setEditingItem(null);
        setPrefillItem({
            name: `${item.name} (Copy)`,
            price: item.price,
            category: item.category || "",
            description: item.description || "",
            isAvailable: item.isAvailable !== false,
            sourceName: item.name,
        });
        setView("add");
    };

    useEffect(() => {
        if (view === "edit" && editingItem && formRef.current) {
            const form = formRef.current;
            const nameEl = form.elements.namedItem("name") as HTMLInputElement | null;
            if (nameEl) nameEl.value = editingItem.name || "";
            const priceEl = form.elements.namedItem("price") as HTMLInputElement | null;
            if (priceEl) priceEl.value = editingItem.price !== undefined ? String(editingItem.price) : "";
            const catEl = form.elements.namedItem("category") as HTMLSelectElement | null;
            if (catEl) catEl.value = editingItem.category || "";
            const descEl = form.elements.namedItem("description") as HTMLTextAreaElement | null;
            if (descEl) descEl.value = editingItem.description || "";
            const isAvail = editingItem.isAvailable !== false;
            const availRadios = form.elements.namedItem("isAvailable") as RadioNodeList | null;
            if (availRadios && typeof availRadios.value !== "undefined") {
                availRadios.value = isAvail ? "true" : "false";
            }
        }
    }, [view, editingItem]);

    useEffect(() => {
        if (view === "add" && formRef.current) {
            const form = formRef.current;
            const nameEl = form.elements.namedItem("name") as HTMLInputElement | null;
            if (nameEl) nameEl.value = prefillItem?.name || "";
            const priceEl = form.elements.namedItem("price") as HTMLInputElement | null;
            if (priceEl) priceEl.value = prefillItem?.price !== undefined ? String(prefillItem.price) : "";
            const catEl = form.elements.namedItem("category") as HTMLSelectElement | null;
            if (catEl) catEl.value = prefillItem?.category || "";
            const descEl = form.elements.namedItem("description") as HTMLTextAreaElement | null;
            if (descEl) descEl.value = prefillItem?.description || "";
            const availRadios = form.elements.namedItem("isAvailable") as RadioNodeList | null;
            if (availRadios && typeof availRadios.value !== "undefined") {
                availRadios.value = "true";
            }
        }
    }, [view, prefillItem]);

    const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value.replace(/[^0-9.]/g, "");
        const parts = val.split(".");
        if (parts.length > 2) {
            e.target.value = parts[0] + "." + parts.slice(1).join("");
        } else {
            e.target.value = val;
        }
    };

    const handleDelete = async () => {
        const id = deleteModal.id;
        if (!id) return;

        setLoading(true);
        try {
            const res = await deleteMenuEntry(id);
            if (res.success) {
                setMenuItems(prev => prev.filter(item => item._id.toString() !== id));
                setDeleteModal({ isOpen: false, id: "" });
                router.refresh();
            } else {
                alert(res.error || "Delete failed");
            }
        } catch (err) {
            console.error(err);
            alert("An error occurred during deletion");
        }
        setLoading(false);
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;

        setLoading(true);
        try {
            const res = await deleteMultipleMenuEntries(selectedIds);
            if (res.success) {
                setMenuItems(prev => prev.filter(item => !selectedIds.includes(item._id.toString())));
                setSelectedIds([]);
                setIsBulkDeleteModalOpen(false);
                router.refresh();
            } else {
                alert(res.error || "Bulk delete failed");
            }
        } catch (err) {
            console.error(err);
            alert("An error occurred during bulk deletion");
        }
        setLoading(false);
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === menuItems.length && menuItems.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(menuItems.map(item => item._id.toString()));
        }
    };

    const toggleSelectItem = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        const formData = new FormData(e.currentTarget);

        if (view === "edit" && editingItem) {
            const res = await updateMenuEntry(editingItem._id.toString(), formData);
            if (res.success && res.menuItem) {
                setMenuItems(prev => prev.map(item => item._id?.toString() === res.menuItem._id?.toString() ? res.menuItem : item));
                setSuccess(true);
                setTimeout(() => {
                    setSuccess(false);
                    setView("list");
                    setEditingItem(null);
                    setPrefillItem(null);
                    router.refresh();
                }, 1000);
            } else {
                alert(res.error || "Failed to update menu item");
            }
        } else {
            const res = await createMenuEntry(formData);
            if (res.success && res.menuItem) {
                setMenuItems(prev => [res.menuItem, ...prev]);
                setSuccess(true);
                setTimeout(() => {
                    setSuccess(false);
                    setView("list");
                    setPrefillItem(null);
                    router.refresh();
                }, 1000);
            } else {
                alert(res.error || "Failed to create menu item");
            }
        }
        setLoading(false);
    };

    const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setLoading(true);
        const isXlsx = file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls');

        if (isXlsx) {
            // Parse Excel with SheetJS
            const buffer = await file.arrayBuffer();
            const XLSX = await import('xlsx');
            const wb = XLSX.read(buffer, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const data: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1 }) as string[][];
            if (data.length < 2) {
                alert('Excel file must have at least a header row and one data row.');
                setLoading(false);
                return;
            }
            const headers = (data[0] as any[]).map(h => String(h ?? ''));
            const rows = (data.slice(1) as any[][]).map(row =>
                headers.map((_h, i) => String(row[i] ?? ''))
            ).filter(row => row.some(cell => cell.trim() !== ''));

            setCsvData({ headers, rows });
            setIsMappingModalOpen(true);
            setLoading(false);
            e.target.value = '';
        } else {
            // Parse CSV
            const parseCSVLine = (line: string) => {
                const values = [];
                let current = '';
                let inQuotes = false;
                for (let i = 0; i < line.length; i++) {
                    const char = line[i];
                    if (char === '"') {
                        inQuotes = !inQuotes;
                    } else if (char === ',' && !inQuotes) {
                        values.push(current.trim().replace(/^"|"$/g, ''));
                        current = '';
                    } else {
                        current += char;
                    }
                }
                values.push(current.trim().replace(/^"|"$/g, ''));
                return values;
            };

            const reader = new FileReader();
            reader.onload = async (event) => {
                const text = event.target?.result as string;
                const lines = text.split('\n').map(l => l.trim()).filter(l => l !== '');
                if (lines.length < 2) {
                    alert('CSV must have at least a header row and one data row.');
                    setLoading(false);
                    return;
                }

                const headers = parseCSVLine(lines[0]);
                const rows = lines.slice(1).map(l => parseCSVLine(l));

                setCsvData({ headers, rows });
                setIsMappingModalOpen(true);
                setLoading(false);
                e.target.value = '';
            };
            reader.readAsText(file);
        }
    };

    const handleMappingConfirm = async (mapping: Record<string, string>, mode: "append" | "replace" | "sync" = "append") => {
        if (!csvData) return;
        setIsMappingModalOpen(false);
        setLoading(true);

        const { headers, rows } = csvData;
        const nameIdx = headers.indexOf(mapping.name);
        const priceIdx = headers.indexOf(mapping.price);
        const categoryIdx = mapping.category ? headers.indexOf(mapping.category) : -1;
        const descIdx = mapping.description ? headers.indexOf(mapping.description) : -1;

        const itemsToImport = rows.map(row => {
            const priceVal = parseFloat(row[priceIdx]);
            return {
                name: row[nameIdx],
                price: isNaN(priceVal) ? 0 : priceVal,
                category: categoryIdx !== -1 ? row[categoryIdx] : "",
                description: descIdx !== -1 ? row[descIdx] : ""
            };
        }).filter(item => item.name && item.name.trim() !== "");

        if (itemsToImport.length === 0) {
            alert("No valid items found to import.");
            setLoading(false);
            return;
        }

        try {
            const res = await importMenuItemsFromCSV(itemsToImport, mode);
            if (res.success) {
                if (res.mode === "replace") {
                    alert(`✅ Catalog Replaced!\nRemoved previous items and imported ${res.count} fresh items from scratch.`);
                } else if (res.mode === "sync") {
                    alert(`✅ Catalog Synced & Reconciled!\n• Updated matching items: ${res.updatedCount || 0}\n• Added new items: ${res.createdCount || 0}\n• Deleted missing items: ${res.deletedCount || 0}`);
                } else {
                    alert(`✅ Successfully appended ${res.count} items to your catalog!`);
                }
                router.refresh();
                window.location.reload();
            } else {
                alert(res.error || "Import failed");
            }
        } catch (err) {
            console.error(err);
            alert("An error occurred during import");
        }
        setLoading(false);
    };

    const handleDeleteCategory = async () => {
        const id = deleteCategoryModal.id;
        if (!id) return;

        setLoading(true);
        try {
            const res = await deleteCategory(id);
            if (res.success) {
                setCategories(prev => prev.filter(c => c._id !== id));
                setDeleteCategoryModal({ isOpen: false, id: "" });
                router.refresh();
            } else {
                alert(res.error || "Delete failed");
            }
        } catch (err) {
            console.error(err);
            alert("An error occurred during deletion");
        }
        setLoading(false);
    };

    return (
        <div className="space-y-8 pb-12">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
                        {activeTab === "items" ? "Menu Items" : "Categories"}
                    </h1>
                    <p className="text-gray-500 text-sm mt-1">
                        {activeTab === "items"
                            ? "Manage your standard inventory items and pricing."
                            : "Organize your menu into groups for easier management."}
                    </p>
                </div>
                {view === "list" ? (
                    <div className="flex flex-wrap gap-3 w-full md:w-auto">
                        {activeTab === "items" && (
                            <label className="flex-1 md:flex-none flex items-center justify-center gap-2 py-3 px-5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-2xl font-bold shadow-sm cursor-pointer">
                                <FileUp size={18} className="text-orange-500" />
                                Import CSV / Excel
                                <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleCSVUpload} disabled={loading} />
                            </label>
                        )}
                        <button
                            onClick={() => {
                                if (activeTab === "items") {
                                    handleAddFromScratch();
                                } else {
                                    setEditingCategory(null);
                                    setIsCategoryModalOpen(true);
                                }
                            }}
                            className="flex-1 md:flex-none flex items-center justify-center gap-2 py-3 px-6 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-bold shadow-lg shadow-orange-100 transition-all active:scale-95"
                        >
                            {activeTab === "items" ? (
                                <><PlusCircle size={18} /> Add Item from Scratch</>
                            ) : (
                                <><PlusCircle size={18} /> Add Category</>
                            )}
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={() => { setView("list"); setEditingItem(null); setPrefillItem(null); }}
                        className="flex items-center justify-center gap-2 py-3 px-6 bg-white border border-gray-200 text-gray-600 rounded-2xl font-bold hover:bg-gray-50 transition-all active:scale-95 shadow-sm"
                    >
                        <ArrowLeft size={18} /> Back to Catalog
                    </button>
                )}
            </div>

            {view === "list" && (
                <div className="flex p-1 bg-gray-100/50 rounded-2xl w-fit">
                    <button
                        onClick={() => handleTabChange("items")}
                        className={`px-6 py-2.5 rounded-xl transition-all font-black text-xs uppercase tracking-widest ${activeTab === "items"
                            ? "bg-white text-orange-600 shadow-sm"
                            : "text-gray-400 hover:text-gray-600"
                            }`}
                    >
                        Menu Items
                    </button>
                    <button
                        onClick={() => handleTabChange("categories")}
                        className={`px-6 py-2.5 rounded-xl transition-all font-black text-xs uppercase tracking-widest ${activeTab === "categories"
                            ? "bg-white text-orange-600 shadow-sm"
                            : "text-gray-400 hover:text-gray-600"
                            }`}
                    >
                        Categories
                    </button>
                </div>
            )}

            {view === "add" || view === "edit" ? (
                <div className="max-w-xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="bg-white p-8 rounded-3xl shadow-xl border border-orange-50 relative overflow-hidden">
                        {success && (
                            <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex flex-col items-center justify-center space-y-4 animate-in fade-in zoom-in duration-300">
                                <div className="w-16 h-16 bg-green-50 text-green-500 rounded-full flex items-center justify-center">
                                    <CheckCircle2 size={32} />
                                </div>
                                <h3 className="text-xl font-bold text-gray-900">{view === "edit" ? "Item Updated!" : "Item Added!"}</h3>
                                <p className="text-gray-500 text-sm">Updating catalog...</p>
                            </div>
                        )}

                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-3">
                                <div className={`p-3 rounded-2xl ${prefillItem ? 'bg-blue-50 text-blue-600' : 'bg-orange-50 text-orange-600'}`}>
                                    {view === "edit" ? <Pencil size={24} /> : prefillItem ? <CopyPlus size={24} /> : <PlusCircle size={24} />}
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-gray-900 tracking-tight">
                                        {view === "edit" ? "Edit Item Details" : prefillItem ? "Append Item (Based on Existing)" : "Add Item from Scratch"}
                                    </h2>
                                    {prefillItem && (
                                        <p className="text-xs text-blue-600 font-semibold mt-0.5">
                                            Pre-filled from &ldquo;{prefillItem.name}&rdquo;. Adjust details and save to append to catalog.
                                        </p>
                                    )}
                                </div>
                            </div>
                            {prefillItem && (
                                <button
                                    type="button"
                                    onClick={handleAddFromScratch}
                                    className="text-xs text-gray-500 hover:text-orange-600 font-bold underline px-2 py-1"
                                >
                                    Reset to Scratch
                                </button>
                            )}
                        </div>

                        <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
                            <div className="space-y-1.5">
                                <label htmlFor="name" className="block text-xs font-black text-gray-400 uppercase tracking-widest px-1">Item Name *</label>
                                <input
                                    type="text"
                                    id="name"
                                    name="name"
                                    required
                                    placeholder="e.g. Chocolate Cake"
                                    className="block w-full px-5 py-4 bg-gray-50/50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all text-sm text-black"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="price" className="block text-xs font-black text-gray-400 uppercase tracking-widest px-1">Price (₹) *</label>
                                <div className="relative">
                                    <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                    <input
                                        type="text"
                                        id="price"
                                        name="price"
                                        required
                                        placeholder="0.00"
                                        onChange={handlePriceChange}
                                        className="block w-full pl-12 pr-5 py-4 bg-gray-50/50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all text-sm text-black font-bold"
                                    />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="category" className="block text-xs font-black text-gray-400 uppercase tracking-widest px-1">Category</label>
                                <div className="relative">
                                    <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 z-10" size={18} />
                                    <div className="flex gap-2 relative">
                                        <select
                                            id="category"
                                            name="category"
                                            className="block w-full pl-12 pr-5 py-4 bg-gray-50/50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all text-sm text-black appearance-none font-medium cursor-pointer"
                                        >
                                            <option value="">Uncategorized</option>
                                            {categories.map((c: any) => (
                                                <option key={c._id} value={c.name}>{c.name}</option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            onClick={() => setIsCategoryModalOpen(true)}
                                            className="px-4 py-4 bg-orange-100 text-orange-600 rounded-2xl hover:bg-orange-200 font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1 shadow-sm active:scale-95"
                                        >
                                            <PlusCircle size={18} />
                                            <span className="hidden sm:inline">New</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="description" className="block text-xs font-black text-gray-400 uppercase tracking-widest px-1">Description (Optional)</label>
                                <textarea
                                    id="description"
                                    name="description"
                                    rows={2}
                                    placeholder="Brief item description or notes..."
                                    className="block w-full px-5 py-3 bg-gray-50/50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all text-sm text-black resize-none"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-black text-gray-400 uppercase tracking-widest px-1">Availability Status</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <label className="flex items-center gap-3 p-3.5 border rounded-2xl cursor-pointer transition-all border-emerald-200 bg-emerald-50/30 hover:bg-emerald-50/60 has-[:checked]:border-emerald-500 has-[:checked]:ring-2 has-[:checked]:ring-emerald-400">
                                        <input
                                            type="radio"
                                            name="isAvailable"
                                            value="true"
                                            defaultChecked={editingItem ? editingItem.isAvailable !== false : true}
                                            className="text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                                        />
                                        <div>
                                            <span className="block text-xs font-black text-emerald-950">Available</span>
                                            <span className="block text-[10px] text-emerald-700">Ready for billing</span>
                                        </div>
                                    </label>
                                    <label className="flex items-center gap-3 p-3.5 border rounded-2xl cursor-pointer transition-all border-amber-200 bg-amber-50/30 hover:bg-amber-50/60 has-[:checked]:border-amber-500 has-[:checked]:ring-2 has-[:checked]:ring-amber-400">
                                        <input
                                            type="radio"
                                            name="isAvailable"
                                            value="false"
                                            defaultChecked={editingItem ? editingItem.isAvailable === false : false}
                                            className="text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                                        />
                                        <div>
                                            <span className="block text-xs font-black text-amber-950">Unavailable</span>
                                            <span className="block text-[10px] text-amber-700">Disabled from billing</span>
                                        </div>
                                    </label>
                                </div>
                                <p className="text-[11px] text-gray-400 px-1">
                                    Unavailable items are temporarily or permanently disabled and won&apos;t appear when creating new invoices, preserving your transaction history.
                                </p>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className={`w-full py-5 px-4 text-white rounded-2xl font-black shadow-xl transition-all active:scale-95 text-sm flex items-center justify-center gap-2 ${
                                    prefillItem 
                                        ? "bg-blue-600 hover:bg-blue-700 shadow-blue-100" 
                                        : "bg-orange-600 hover:bg-orange-700 shadow-orange-100"
                                }`}
                            >
                                {loading 
                                    ? "Saving..." 
                                    : (view === "edit" ? "Update Menu Item" : prefillItem ? "Append Item to Catalog" : "Save Menu Item")
                                }
                            </button>
                        </form>
                    </div>
                </div>
            ) : (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                        {/* Card Header & Summary */}
                        <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex flex-wrap items-center gap-3">
                                <h2 className="text-lg font-black text-gray-800 flex items-center gap-2">
                                    {activeTab === "items" ? (
                                        <><LayoutGrid className="text-orange-500" size={20} /> Item Catalog</>
                                    ) : (
                                        <><Tag className="text-orange-500" size={20} /> Categories</>
                                    )}
                                </h2>
                                <span className="bg-orange-50 text-orange-600 text-[10px] font-black px-3 py-1.5 rounded-full uppercase tracking-wider">
                                    {activeTab === "items" 
                                        ? `${totalItemsCount ?? menuItems.length} Products` 
                                        : `${categories.length} Categories`}
                                </span>
                                {activeTab === "items" && hasActiveFilters && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                        Filtered: {menuItems.length} shown
                                    </span>
                                )}
                            </div>

                            {/* Bulk Actions for Selected Items */}
                            {activeTab === "items" && selectedIds.length > 0 && (
                                <div className="flex items-center gap-2 animate-in fade-in zoom-in-95 duration-150">
                                    <span className="text-xs font-bold text-gray-500 mr-1">
                                        {selectedIds.length} selected
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleBulkToggleAvailability(true)}
                                        className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold rounded-xl border border-emerald-200 transition-colors"
                                    >
                                        Enable
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleBulkToggleAvailability(false)}
                                        className="px-3 py-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-bold rounded-xl border border-amber-200 transition-colors"
                                    >
                                        Disable
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setIsBulkDeleteModalOpen(true)}
                                        className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold rounded-xl border border-red-200 transition-colors"
                                    >
                                        Delete
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Interactive Filter Toolbar for Menu Items */}
                        {activeTab === "items" && (
                            <div className="p-4 sm:p-5 bg-gradient-to-r from-gray-50/70 via-orange-50/20 to-gray-50/70 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 max-w-3xl">
                                    {/* 1. Filter by Product Name */}
                                    <div className="relative flex-1 min-w-[200px] sm:min-w-[260px]">
                                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    applyFilters(searchQuery, selectedCategory, availabilityFilter);
                                                }
                                            }}
                                            placeholder="Search by product name..."
                                            className="w-full pl-10 pr-9 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all shadow-sm"
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearchQuery("");
                                                    applyFilters("", selectedCategory, availabilityFilter);
                                                }}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
                                                title="Clear search"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>

                                    {/* 2. Filter by Category */}
                                    <div className="relative min-w-[170px] sm:min-w-[200px]">
                                        <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={15} />
                                        <select
                                            value={selectedCategory}
                                            onChange={(e) => handleCategoryFilter(e.target.value)}
                                            className="w-full pl-10 pr-8 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all appearance-none cursor-pointer shadow-sm"
                                        >
                                            <option value="all">All Categories</option>
                                            <option value="uncategorized">
                                                Uncategorized {getCategoryItemCount("uncategorized") > 0 ? `(${getCategoryItemCount("uncategorized")})` : ""}
                                            </option>
                                            {(allCategories.length > 0 ? allCategories : categories).map((c: any) => {
                                                const count = getCategoryItemCount(c.name);
                                                return (
                                                    <option key={c._id || c.name} value={c.name}>
                                                        {c.name} ({count})
                                                    </option>
                                                );
                                            })}
                                        </select>
                                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={15} />
                                    </div>
                                </div>

                                {/* 3. Availability Filter + Reset Action */}
                                <div className="flex items-center gap-2 self-start md:self-auto">
                                    <div className="flex items-center gap-1 bg-white border border-gray-200/90 p-1 rounded-xl shadow-sm">
                                        <button
                                            type="button"
                                            onClick={() => handleAvailabilityFilter("all")}
                                            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all ${
                                                availabilityFilter === "all"
                                                    ? "bg-orange-50 text-orange-600 shadow-sm"
                                                    : "text-gray-500 hover:text-gray-900"
                                            }`}
                                        >
                                            All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleAvailabilityFilter("available")}
                                            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all flex items-center gap-1.5 ${
                                                availabilityFilter === "available"
                                                    ? "bg-emerald-50 text-emerald-700 shadow-sm"
                                                    : "text-gray-500 hover:text-emerald-700"
                                            }`}
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                            Available
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleAvailabilityFilter("unavailable")}
                                            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all flex items-center gap-1.5 ${
                                                availabilityFilter === "unavailable"
                                                    ? "bg-amber-50 text-amber-700 shadow-sm"
                                                    : "text-gray-500 hover:text-amber-700"
                                            }`}
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                            Unavailable
                                        </button>
                                    </div>

                                    {/* Reset Filters Button */}
                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            onClick={handleClearFilters}
                                            className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-orange-50 border border-gray-200 hover:border-orange-200 text-gray-600 hover:text-orange-600 text-xs font-bold rounded-xl transition-all shadow-sm"
                                            title="Clear all active filters"
                                        >
                                            <RotateCcw size={13} />
                                            <span className="hidden sm:inline">Reset</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                        <div className="overflow-x-auto">
                            {activeTab === "items" ? (
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50/50">
                                        <tr>
                                            <th className="px-6 py-4 w-12 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.length === menuItems.length && menuItems.length > 0}
                                                    onChange={toggleSelectAll}
                                                    className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                                                />
                                            </th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Product Info</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Category</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Status</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Price</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right px-10">Manage</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {menuItems.map((item) => {
                                            const isAvail = item.isAvailable !== false;
                                            return (
                                            <tr key={item._id.toString()} className={`hover:bg-orange-50/20 transition-colors group ${selectedIds.includes(item._id.toString()) ? 'bg-orange-50/30' : ''} ${!isAvail ? 'bg-gray-50/40 opacity-80' : ''}`}>
                                                <td className="px-6 py-5 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedIds.includes(item._id.toString())}
                                                        onChange={() => toggleSelectItem(item._id.toString())}
                                                        className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                                                    />
                                                </td>
                                                <td className="px-6 py-5">
                                                    <div className="flex items-center gap-4">
                                                        <div className={`min-w-[40px] h-10 rounded-xl flex items-center justify-center text-white font-black text-sm shadow-md ${isAvail ? 'bg-gradient-to-br from-orange-400 to-red-500' : 'bg-gray-400'}`}>
                                                            {item.name.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <p className={`text-sm font-bold ${!isAvail ? 'text-gray-500 line-through decoration-gray-300' : 'text-gray-900'}`}>{item.name}</p>
                                                                {!isAvail && (
                                                                    <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-md bg-amber-100 text-amber-800">
                                                                        Unavailable
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {item.description && (
                                                                <p className="text-[10px] text-gray-400 font-medium truncate max-w-[200px]">
                                                                    {item.description}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-5 text-center">
                                                    {item.category ? (
                                                        <span className="px-3 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg bg-orange-100 text-orange-700">
                                                            {item.category}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-300 text-[10px] italic">Universal</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-5 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleAvailability(item)}
                                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black transition-all ${
                                                            isAvail
                                                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 shadow-sm"
                                                                : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 shadow-sm"
                                                        }`}
                                                        title={isAvail ? "Item is active. Click to disable (Mark Unavailable)" : "Item is disabled. Click to enable (Mark Available)"}
                                                    >
                                                        <span className={`w-2 h-2 rounded-full ${isAvail ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
                                                        {isAvail ? "Available" : "Unavailable"}
                                                    </button>
                                                </td>
                                                <td className="px-6 py-5 text-right font-black text-gray-900 text-sm">
                                                    ₹{parseFloat(item.price).toFixed(2)}
                                                </td>
                                                <td className="px-6 py-5 text-right px-10">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            onClick={() => handleToggleAvailability(item)}
                                                            className={`p-2.5 rounded-xl transition-all ${
                                                                isAvail
                                                                    ? "text-gray-400 hover:text-amber-600 hover:bg-amber-50"
                                                                    : "text-emerald-500 hover:text-emerald-700 hover:bg-emerald-50"
                                                            }`}
                                                            title={isAvail ? "Disable item (Temporarily not available)" : "Enable item (Available for billing)"}
                                                        >
                                                            {isAvail ? <EyeOff size={18} /> : <Eye size={18} />}
                                                        </button>
                                                        <button
                                                            onClick={() => handleAppendAfter(item)}
                                                            className="p-2.5 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all"
                                                            title={`Append item after "${item.name}" (Duplicate with pre-filled category/price)`}
                                                        >
                                                            <CopyPlus size={18} />
                                                        </button>
                                                        <button
                                                            onClick={() => { setEditingItem(item); setPrefillItem(null); setView("edit"); }}
                                                            className="p-2.5 text-orange-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                                                            title="Edit Item"
                                                        >
                                                            <Pencil size={18} />
                                                        </button>
                                                        <button
                                                            onClick={() => setDeleteModal({ isOpen: true, id: item._id.toString() })}
                                                            className="p-2.5 text-red-100 group-hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                                                            title="Delete Item"
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                            );
                                        })}
                                        {menuItems.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="px-6 py-20 text-center">
                                                    {hasActiveFilters ? (
                                                        <div className="max-w-md mx-auto space-y-3">
                                                            <div className="w-16 h-16 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                                                                <Search size={28} />
                                                            </div>
                                                            <h3 className="text-base font-extrabold text-gray-900">No matching menu items</h3>
                                                            <p className="text-xs text-gray-500 leading-relaxed">
                                                                We couldn&apos;t find any items matching{" "}
                                                                {searchQuery ? <strong className="text-gray-800">&ldquo;{searchQuery}&rdquo;</strong> : "your filter criteria"}
                                                                {selectedCategory !== "all" ? <> in category <strong className="text-gray-800">&ldquo;{selectedCategory}&rdquo;</strong></> : ""}.
                                                            </p>
                                                            <button
                                                                type="button"
                                                                onClick={handleClearFilters}
                                                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
                                                            >
                                                                <RotateCcw size={13} />
                                                                <span>Reset All Filters</span>
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                                                <LayoutGrid className="text-gray-200" size={40} />
                                                            </div>
                                                            <p className="text-sm text-gray-500 font-bold">Your menu catalog is empty</p>
                                                            <p className="text-xs text-gray-400 mt-1">Add items to start building invoices.</p>
                                                        </>
                                                    )}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            ) : (
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50/50">
                                        <tr>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest pl-12">Category Name</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Items</th>
                                            <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right px-10">Manage</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {categories.map((cat) => {
                                            const itemCount = getCategoryItemCount(cat.name);
                                            return (
                                                <tr key={cat._id.toString()} className="hover:bg-orange-50/20 transition-colors group">
                                                    <td className="px-6 py-5 pl-12">
                                                        <div className="flex items-center gap-4">
                                                            <div
                                                                className="w-3 h-3 rounded-full shadow-sm"
                                                                style={{ backgroundColor: cat.color || '#f97316' }}
                                                            />
                                                            <div>
                                                                <p className="text-sm font-bold text-gray-900">{cat.name}</p>
                                                                {cat.description && (
                                                                    <p className="text-[10px] text-gray-400 font-medium truncate max-w-[200px]">
                                                                        {cat.description}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleViewCategoryInCatalog(cat.name)}
                                                            className="px-3 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg bg-orange-50 text-orange-600 hover:bg-orange-100 hover:text-orange-700 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                                                            title={`Filter full catalog by "${cat.name}"`}
                                                        >
                                                            <span>{itemCount} {itemCount === 1 ? 'Item' : 'Items'}</span>
                                                        </button>
                                                    </td>
                                                    <td className="px-6 py-5 text-right px-10">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setViewingCategory(cat)}
                                                                className="p-2.5 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all"
                                                                title={`View all products in ${cat.name}`}
                                                            >
                                                                <Eye size={18} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => { setEditingCategory(cat); setIsCategoryModalOpen(true); }}
                                                                className="p-2.5 text-orange-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                                                                title="Edit Category"
                                                            >
                                                                <Pencil size={18} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteCategoryModal({ isOpen: true, id: cat._id.toString() })}
                                                                className="p-2.5 text-red-100 group-hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                                                                title="Delete Category"
                                                                disabled={itemCount > 0}
                                                            >
                                                                <Trash2 size={18} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {categories.length === 0 && (
                                            <tr>
                                                <td colSpan={3} className="px-6 py-20 text-center">
                                                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                                        <Tag className="text-gray-200" size={40} />
                                                    </div>
                                                    <p className="text-sm text-gray-500 font-bold">No categories yet</p>
                                                    <p className="text-xs text-gray-400 mt-1">Create categories to organize your menu.</p>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                        {activeTab === "items" && totalItemPages > 1 && (
                            <Pagination
                                currentPage={currentPage}
                                totalPages={totalItemPages}
                                onPageChange={handlePageChange}
                            />
                        )}
                        {activeTab === "categories" && totalCategoryPages > 1 && (
                            <Pagination
                                currentPage={currentPage}
                                totalPages={totalCategoryPages}
                                onPageChange={handlePageChange}
                            />
                        )}
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, id: "" })}
                onConfirm={handleDelete}
                title="Delete Menu Item?"
                message="This item will be removed from your catalog. Existing invoices with this item will not be affected."
                confirmText="Yes, Remove Item"
                isLoading={loading}
            />

            <ConfirmModal
                isOpen={isBulkDeleteModalOpen}
                onClose={() => setIsBulkDeleteModalOpen(false)}
                onConfirm={handleBulkDelete}
                title={`Delete ${selectedIds.length} Items?`}
                message={`Are you sure you want to remove these ${selectedIds.length} items from your catalog? This action cannot be undone.`}
                confirmText="Yes, Delete All"
                isLoading={loading}
            />

            <CSVMappingModal
                isOpen={isMappingModalOpen}
                onClose={() => setIsMappingModalOpen(false)}
                headers={csvData?.headers || []}
                previewRows={csvData?.rows.slice(0, 3) || []}
                onConfirm={handleMappingConfirm}
            />

            <ConfirmModal
                isOpen={deleteCategoryModal.isOpen}
                onClose={() => setDeleteCategoryModal({ isOpen: false, id: "" })}
                onConfirm={handleDeleteCategory}
                title="Delete Category?"
                message="Are you sure you want to delete this category? This will not delete the items in this category, but they will become uncategorized."
                confirmText="Yes, Delete Category"
                isLoading={loading}
            />

            <CreateCategoryModal
                isOpen={isCategoryModalOpen}
                onClose={() => {
                    setIsCategoryModalOpen(false);
                    setEditingCategory(null);
                }}
                editingCategory={editingCategory}
                onSuccess={(newCat) => {
                    if (editingCategory) {
                        setCategories(prev => prev.map(c => c._id === newCat._id ? newCat : c).sort((a, b) => a.name.localeCompare(b.name)));
                    } else {
                        setCategories(prev => [...prev, newCat].sort((a, b) => a.name.localeCompare(b.name)));
                    }
                    setTimeout(() => {
                        if (formRef.current && activeTab === "items") {
                            const catEl = formRef.current.elements.namedItem("category") as HTMLSelectElement | null;
                            if (catEl) catEl.value = newCat.name;
                        }
                    }, 50);
                    router.refresh();
                }}
            />

            {selectedIds.length > 0 && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 animate-in slide-in-from-bottom-8 duration-500">
                    <div className="bg-gray-900 border border-white/10 px-6 sm:px-8 py-4 sm:py-5 rounded-[2rem] shadow-2xl backdrop-blur-xl flex flex-wrap items-center gap-4 sm:gap-6 ring-1 ring-white/20">
                        <div className="flex flex-col">
                            <span className="text-white font-black text-sm tracking-tight">{selectedIds.length} items selected</span>
                            <span className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Bulk Actions</span>
                        </div>
                        <div className="h-8 w-px bg-white/10 hidden sm:block" />
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => handleBulkToggleAvailability(true)}
                                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-950/20 transition-all active:scale-95"
                                title="Mark selected items as available for billing"
                            >
                                <CheckCircle2 size={15} />
                                Make Available
                            </button>
                            <button
                                onClick={() => handleBulkToggleAvailability(false)}
                                className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black shadow-lg shadow-amber-950/20 transition-all active:scale-95"
                                title="Mark selected items as unavailable (disabled from billing)"
                            >
                                <EyeOff size={15} />
                                Disable
                            </button>
                            <button
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black shadow-lg shadow-red-950/20 transition-all active:scale-95"
                                title="Delete selected items permanently"
                            >
                                <Trash2 size={15} />
                                Delete
                            </button>
                            <button
                                onClick={() => setSelectedIds([])}
                                className="px-3 py-2 text-gray-400 hover:text-white text-xs font-black transition-colors"
                            >
                                Deselect
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {loading && !isMappingModalOpen && !deleteModal.isOpen && !isBulkDeleteModalOpen && (
                <div className="fixed inset-0 z-[120] bg-white/60 backdrop-blur-sm flex items-center justify-center">
                    <div className="flex flex-col items-center gap-4">
                        <Loader2 className="w-12 h-12 text-orange-500 animate-spin" />
                        <p className="text-sm font-black text-gray-900 animate-pulse">Processing your catalog...</p>
                    </div>
                </div>
            )}

            <CategoryProductsModal
                isOpen={Boolean(viewingCategory)}
                onClose={() => setViewingCategory(null)}
                category={viewingCategory}
                onViewInCatalog={handleViewCategoryInCatalog}
                onEditItem={(item) => {
                    setEditingItem(item);
                    setView("edit");
                }}
                onAddItemToCategory={handleAddItemWithCategory}
            />
        </div>
    );
}
