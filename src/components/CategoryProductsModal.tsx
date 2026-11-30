"use client";

import { useState, useEffect } from "react";
import { 
    X, 
    Tag, 
    Search, 
    ExternalLink, 
    PlusCircle, 
    Loader2, 
    CheckCircle2, 
    AlertCircle, 
    IndianRupee, 
    Pencil, 
    Layers,
    Eye
} from "lucide-react";
import { getItemsByCategory, toggleMenuItemAvailability } from "@/app/actions/menu";

interface CategoryProductsModalProps {
    isOpen: boolean;
    onClose: () => void;
    category: {
        _id?: string;
        name: string;
        description?: string;
        color?: string;
    } | null;
    onViewInCatalog: (categoryName: string) => void;
    onEditItem?: (item: any) => void;
    onAddItemToCategory?: (categoryName: string) => void;
}

export default function CategoryProductsModal({
    isOpen,
    onClose,
    category,
    onViewInCatalog,
    onEditItem,
    onAddItemToCategory,
}: CategoryProductsModalProps) {
    const [items, setItems] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [error, setError] = useState<string | null>(null);

    // Fetch products when modal opens for the selected category
    useEffect(() => {
        if (!isOpen || !category) {
            setItems([]);
            setSearchTerm("");
            setError(null);
            return;
        }

        let isMounted = true;
        setLoading(true);
        setError(null);

        getItemsByCategory(category.name)
            .then((res) => {
                if (!isMounted) return;
                if (res.success && res.items) {
                    setItems(res.items);
                } else {
                    setError(res.error || "Failed to load products for this category");
                }
            })
            .catch(() => {
                if (isMounted) setError("Network error loading products");
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [isOpen, category]);

    // Lock body scroll when modal is open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [isOpen]);

    if (!isOpen || !category) return null;

    // Filter items locally by search query
    const filteredItems = items.filter((item) =>
        item.name.toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
        (item.description && item.description.toLowerCase().includes(searchTerm.toLowerCase().trim()))
    );

    const availableCount = items.filter((i) => i.isAvailable !== false).length;
    const unavailableCount = items.length - availableCount;

    const handleToggleItemAvailability = async (item: any) => {
        const newStatus = item.isAvailable === false ? true : false;
        // Optimistic update in modal
        setItems((prev) =>
            prev.map((i) => (i._id === item._id ? { ...i, isAvailable: newStatus } : i))
        );

        try {
            const res = await toggleMenuItemAvailability(item._id.toString(), newStatus);
            if (!res.success) {
                // Revert if failed
                setItems((prev) =>
                    prev.map((i) => (i._id === item._id ? { ...i, isAvailable: !newStatus } : i))
                );
            }
        } catch {
            setItems((prev) =>
                prev.map((i) => (i._id === item._id ? { ...i, isAvailable: !newStatus } : i))
            );
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 backdrop-blur-md bg-black/30 animate-in fade-in duration-200">
            <div className="absolute inset-0" onClick={onClose} />

            <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-[28px] sm:rounded-[32px] shadow-2xl border border-gray-100 flex flex-col relative z-10 overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Modal Header */}
                <div className="p-6 border-b border-gray-100 flex items-start justify-between bg-gradient-to-r from-orange-50/40 via-white to-gray-50/40">
                    <div className="flex items-center gap-3.5 min-w-0 pr-4">
                        <div
                            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold shadow-md shrink-0"
                            style={{ backgroundColor: category.color || "#f97316" }}
                        >
                            <Tag size={22} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-xl font-extrabold text-gray-900 tracking-tight truncate">
                                    {category.name}
                                </h3>
                                <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-orange-100 text-orange-800">
                                    {items.length} {items.length === 1 ? "Product" : "Products"}
                                </span>
                            </div>
                            {category.description && (
                                <p className="text-xs text-gray-500 font-medium truncate mt-0.5">
                                    {category.description}
                                </p>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors shrink-0"
                        title="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Sub-header / Filter Toolbar */}
                <div className="px-6 py-3.5 bg-gray-50/70 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search products in this category..."
                            className="w-full pl-9 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all shadow-sm"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    {/* Quick Stats Pill */}
                    {!loading && items.length > 0 && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 self-end sm:self-auto shrink-0">
                            <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {availableCount} Available
                            </span>
                            {unavailableCount > 0 && (
                                <span className="flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-100">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    {unavailableCount} Unavailable
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Products List Body */}
                <div className="p-6 overflow-y-auto flex-1 divide-y divide-gray-100 custom-scrollbar">
                    {loading ? (
                        <div className="py-16 flex flex-col items-center justify-center space-y-3">
                            <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                                Loading products in {category.name}...
                            </p>
                        </div>
                    ) : error ? (
                        <div className="py-12 text-center space-y-2">
                            <div className="w-12 h-12 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
                                <AlertCircle size={24} />
                            </div>
                            <p className="text-sm font-bold text-gray-800">{error}</p>
                            <p className="text-xs text-gray-400">Please try closing and reopening the modal.</p>
                        </div>
                    ) : filteredItems.length > 0 ? (
                        <div className="space-y-2.5">
                            {filteredItems.map((item) => {
                                const isAvail = item.isAvailable !== false;
                                return (
                                    <div
                                        key={item._id.toString()}
                                        className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                                            isAvail
                                                ? "bg-white hover:bg-orange-50/30 border-gray-100 hover:border-orange-100 shadow-sm"
                                                : "bg-gray-50/60 border-gray-200/60 opacity-75"
                                        }`}
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                            <div
                                                className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0 shadow-sm ${
                                                    isAvail
                                                        ? "bg-gradient-to-br from-orange-400 to-red-500"
                                                        : "bg-gray-400"
                                                }`}
                                            >
                                                {item.name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p
                                                        className={`text-sm font-bold truncate ${
                                                            !isAvail ? "text-gray-500 line-through decoration-gray-300" : "text-gray-900"
                                                        }`}
                                                    >
                                                        {item.name}
                                                    </p>
                                                    {!isAvail && (
                                                        <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider rounded bg-amber-100 text-amber-800 shrink-0">
                                                            Disabled
                                                        </span>
                                                    )}
                                                </div>
                                                {item.description && (
                                                    <p className="text-[11px] text-gray-400 truncate max-w-sm mt-0.5">
                                                        {item.description}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                            <div className="text-right">
                                                <span className="text-sm font-black text-gray-900 block">
                                                    ₹{parseFloat(item.price).toFixed(2)}
                                                </span>
                                            </div>

                                            {/* Status toggle pill button */}
                                            <button
                                                type="button"
                                                onClick={() => handleToggleItemAvailability(item)}
                                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                                    isAvail
                                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                                        : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                                }`}
                                                title={isAvail ? "Click to disable" : "Click to enable"}
                                            >
                                                {isAvail ? "Available" : "Unavailable"}
                                            </button>

                                            {/* Edit shortcut button */}
                                            {onEditItem && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onClose();
                                                        onEditItem(item);
                                                    }}
                                                    className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                                                    title="Edit item"
                                                >
                                                    <Pencil size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-14 text-center space-y-3">
                            <div className="w-16 h-16 bg-gray-50 text-gray-300 rounded-2xl flex items-center justify-center mx-auto">
                                <Layers size={32} />
                            </div>
                            <h4 className="text-base font-extrabold text-gray-800">
                                {searchTerm ? "No matching products found" : `No products in ${category.name}`}
                            </h4>
                            <p className="text-xs text-gray-400 max-w-xs mx-auto">
                                {searchTerm
                                    ? `No items match "${searchTerm}" in this category.`
                                    : "You haven't assigned any menu items to this category yet."}
                            </p>
                            {onAddItemToCategory && !searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        onAddItemToCategory(category.name);
                                    }}
                                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                                >
                                    <PlusCircle size={15} />
                                    <span>Add Item to {category.name}</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <div className="p-4 sm:p-5 bg-gray-50/80 border-t border-gray-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="py-2.5 px-5 bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-xl transition-all shadow-sm"
                    >
                        Close
                    </button>

                    <div className="flex items-center gap-2">
                        {onAddItemToCategory && (
                            <button
                                type="button"
                                onClick={() => {
                                    onClose();
                                    onAddItemToCategory(category.name);
                                }}
                                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold rounded-xl transition-all"
                            >
                                <PlusCircle size={15} />
                                <span>Add New Item</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onViewInCatalog(category.name);
                            }}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-black rounded-xl transition-all shadow-md shadow-orange-500/20 active:scale-95"
                        >
                            <span>Open in Full Catalog</span>
                            <ExternalLink size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
