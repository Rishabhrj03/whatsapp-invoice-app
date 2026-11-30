"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { createInvoice, getUploadUrl, updateInvoicePdfUrl, getLogoBase64, uploadFileDirect } from "@/app/actions/invoice";
import { holdInvoice, deleteHeldInvoice } from "@/app/actions/onHold";
import {
    Plus, Trash2, Send, FileDown, Eye, Edit2,
    CheckCircle, UserPlus, ShoppingBag, CreditCard,
    ChevronRight, Calendar, Info, Tag, Check, Printer, ArrowLeft, Minus, Percent,
    FileText, Edit3, X, MessageCircle, Users, Copy, PauseCircle
} from "lucide-react";
// jspdf and jspdf-autotable removed for dynamic import optimization
import CustomerSelector from "./CustomerSelector";
import MenuSelector from "./MenuSelector";
import AddCustomerModal from "./AddCustomerModal";
import CreateCategoryModal from "./CreateCategoryModal";
import CategorySelector from "./CategorySelector";
import { useRouter } from "next/navigation";
import { normalizeWhatsAppPhone } from "@/lib/phone-utils";

export default function CreateInvoiceForm({
    customers: initialCustomers,
    menuItems,
    categories: initialCategories = [],
    user: initialUser,
    coupons = [],
    initialHeldInvoice = null,
    heldCount = 0,
}: {
    customers: any[];
    menuItems: any[];
    categories?: any[];
    user?: any;
    coupons?: any[];
    initialHeldInvoice?: any;
    heldCount?: number;
}) {
    const router = useRouter();
    const [customers, setCustomers] = useState(initialCustomers);
    const [categories, setCategories] = useState(initialCategories);
    const [customerId, setCustomerId] = useState<string>(() => initialHeldInvoice?.customerId || "");
    const [paymentType, setPaymentType] = useState<'Cash' | 'Card' | 'UPI'>(() => initialHeldInvoice?.paymentType || 'Cash');
    const [couponCode, setCouponCode] = useState<string>(() => initialHeldInvoice?.couponCode || "");
    const [appliedCoupon, setAppliedCoupon] = useState<any>(() => initialHeldInvoice?.appliedCoupon || null);
    const [isCouponDropdownOpen, setIsCouponDropdownOpen] = useState(false);
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
    const [pdfUrl, setPdfUrl] = useState("");
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    
    // Stable line item generator ensuring unique React keys and preventing state collision
    const createLineItem = (data?: Partial<{ id: string; categoryId: string; menuEntryId: string; name: string; price: number; quantity: number; description?: string; _menuOpenTrigger?: number }>) => ({
        id: data?.id || `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        categoryId: data?.categoryId || "",
        menuEntryId: data?.menuEntryId || "",
        name: data?.name || "",
        price: data?.price || 0,
        quantity: data?.quantity || 1,
        description: data?.description || "",
        _menuOpenTrigger: data?._menuOpenTrigger || 0,
    });

    const [items, setItems] = useState<{ id: string; categoryId: string; menuEntryId: string; name: string; price: number; quantity: number; description?: string; _menuOpenTrigger?: number }[]>(() => {
        if (initialHeldInvoice?.items?.length) {
            return initialHeldInvoice.items.map((it: any) => createLineItem({
                id: it._id ? it._id.toString() : undefined,
                categoryId: it.categoryId || "",
                menuEntryId: it.menuEntryId || "",
                name: it.name || "",
                price: it.price || 0,
                quantity: it.quantity || 1,
                description: it.description || "",
                _menuOpenTrigger: 0,
            }));
        }
        return [];
    });
    const [descriptionModalItemId, setDescriptionModalItemId] = useState<string | null>(null);
    const [descriptionText, setDescriptionText] = useState("");
    const [comment, setComment] = useState<string>(() => initialHeldInvoice?.comment || "");
    const [loading, setLoading] = useState(false);
    const [successData, setSuccessData] = useState<any>(null);
    const [invoiceId, setInvoiceId] = useState("");
    const [isPreview, setIsPreview] = useState(false);
    const [hasDownloaded, setHasDownloaded] = useState(false);
    const [canShare, setCanShare] = useState(false);

    // On-Hold state
    const [resumedHoldId, setResumedHoldId] = useState<string | null>(() => initialHeldInvoice?._id || null);
    const [resumedHoldReference, setResumedHoldReference] = useState<string>(() => initialHeldInvoice?.holdReference || "");
    const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
    const [holdReferenceInput, setHoldReferenceInput] = useState("");
    const [isHolding, setIsHolding] = useState(false);
    const [holdNotification, setHoldNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const getTodayInputFormat = () => {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const getYesterdayInputFormat = () => {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const getSelectedDateObj = (dateStr: string) => {
        if (!dateStr) return new Date();
        const [y, m, d] = dateStr.split('-').map(Number);
        const now = new Date();
        return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
    };

    const [invoiceDate, setInvoiceDate] = useState<string>(() => initialHeldInvoice?.invoiceDate || getTodayInputFormat());
    const [currentDate, setCurrentDate] = useState("");
    const [logoBase64, setLogoBase64] = useState<string>("");
    const [copiedText, setCopiedText] = useState(false);

    const activeDescriptionItem = items.find((it) => it.id === descriptionModalItemId);

    const openDescriptionModal = (itemId: string) => {
        const target = items.find((it) => it.id === itemId);
        setDescriptionModalItemId(itemId);
        setDescriptionText(target?.description || "");
    };

    const handleSaveDescription = () => {
        if (descriptionModalItemId) {
            const trimmed = descriptionText.trim();
            setItems((prev) =>
                prev.map((it) => {
                    if (it.id !== descriptionModalItemId) return it;
                    const updated = { ...it };
                    if (trimmed) {
                        updated.description = trimmed;
                    } else {
                        delete updated.description;
                    }
                    return updated;
                })
            );
        }
        setDescriptionModalItemId(null);
        setDescriptionText("");
    };

    const handleRemoveDescription = (itemId: string) => {
        setItems((prev) =>
            prev.map((it) => {
                if (it.id !== itemId) return it;
                const updated = { ...it };
                delete updated.description;
                return updated;
            })
        );
    };

    // Check share compatibility on mount
    useEffect(() => {
        setCurrentDate(new Date().toLocaleDateString());
        if (typeof navigator !== "undefined" && !!navigator.share) {
            const file = new File(["test"], "test.pdf", { type: "application/pdf" });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                setCanShare(true);
            }
        }
    }, []);

    const [manualDiscountType, setManualDiscountType] = useState<'FIXED' | 'PERCENTAGE'>(() => initialHeldInvoice?.manualDiscountType || 'FIXED');
    const [manualDiscountValue, setManualDiscountValue] = useState<string>(() => initialHeldInvoice?.manualDiscountValue || "");

    const handleClearResumedBill = () => {
        setResumedHoldId(null);
        setResumedHoldReference("");
        setCustomerId("");
        setItems([]);
        setComment("");
        setManualDiscountValue("");
        setAppliedCoupon(null);
        setCouponCode("");
        setInvoiceDate(getTodayInputFormat());
        router.replace("/invoice/create");
    };

    const handleHoldBill = async () => {
        const validItems = items.filter(i => (i.name && i.name.trim()) || i.menuEntryId);
        if (validItems.length === 0) {
            alert("Please add at least one item before putting this bill on hold.");
            return;
        }

        setIsHolding(true);
        setHoldNotification(null);

        try {
            const customer = customers.find(c => c._id === customerId);
            const holdData = {
                customerId: customerId || undefined,
                customerName: customer?.name || undefined,
                customerPhone: customer?.phoneNumber || undefined,
                customerAddress: customer?.address || undefined,
                items: validItems.map(it => ({
                    categoryId: it.categoryId || undefined,
                    menuEntryId: it.menuEntryId || undefined,
                    name: it.name || "Custom Item",
                    price: it.price || 0,
                    quantity: it.quantity || 1,
                    description: it.description || undefined,
                })),
                totalAmount: grandTotal,
                discountAmount,
                manualDiscountType,
                manualDiscountValue,
                couponCode: appliedCoupon?.code || couponCode || undefined,
                appliedCoupon: appliedCoupon || undefined,
                paymentType,
                comment: comment || undefined,
                invoiceDate,
                holdReference: holdReferenceInput.trim() || undefined,
            };

            const res = await holdInvoice(holdData);
            if (res.success) {
                // If this was an existing held invoice being re-held, delete previous one to prevent duplicates
                if (resumedHoldId && resumedHoldId !== res.holdId) {
                    await deleteHeldInvoice(resumedHoldId);
                }

                setIsHoldModalOpen(false);
                setHoldReferenceInput("");
                setResumedHoldId(null);
                setResumedHoldReference("");

                // Immediately clear the form so the cashier can invoice the waiting customer
                setCustomerId("");
                setItems([]);
                setComment("");
                setManualDiscountValue("");
                setAppliedCoupon(null);
                setCouponCode("");
                setInvoiceDate(getTodayInputFormat());
                setIsPreview(false);

                setHoldNotification({
                    type: "success",
                    message: "Bill placed on hold! Workspace cleared for the next customer."
                });

                router.replace("/invoice/create");
                router.refresh();
                setTimeout(() => setHoldNotification(null), 6000);
            } else {
                alert(res.error || "Failed to hold bill");
            }
        } catch (err: any) {
            console.error("Hold bill error:", err);
            alert(err.message || "An unexpected error occurred");
        } finally {
            setIsHolding(false);
        }
    };

    const totalAmount = items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
    );

    const getCouponDiscount = () => {
        if (!appliedCoupon) return 0;
        if (appliedCoupon.type === 'PERCENTAGE') {
            if (appliedCoupon.applicableTo === 'SPECIFIC_ITEMS') {
                const applicableTotal = items.reduce((sum, item) => {
                    if (appliedCoupon.itemIds.includes(item.menuEntryId)) {
                        return sum + (item.price * item.quantity);
                    }
                    return sum;
                }, 0);
                return (applicableTotal * appliedCoupon.value) / 100;
            }
            return (totalAmount * appliedCoupon.value) / 100;
        } else {
            return appliedCoupon.value;
        }
    };

    const couponDiscount = getCouponDiscount();
    const parsedManual = parseFloat(manualDiscountValue) || 0;
    const manualDiscount = parsedManual > 0 && totalAmount > 0
        ? (manualDiscountType === 'PERCENTAGE'
            ? (totalAmount * Math.min(100, parsedManual)) / 100
            : Math.min(totalAmount, parsedManual))
        : 0;

    const discountAmount = totalAmount > 0 ? Math.min(totalAmount, couponDiscount + manualDiscount) : 0;
    const grandTotal = totalAmount - discountAmount;

    const getDiscountDescription = () => {
        const parts: string[] = [];
        if (manualDiscount > 0) {
            parts.push(manualDiscountType === 'PERCENTAGE' ? `${parsedManual}% Direct` : `₹${parsedManual} Flat`);
        }
        if (appliedCoupon) {
            parts.push(`Coupon ${appliedCoupon.code}`);
        }
        return parts.join(' + ');
    };

    const handleApplyCoupon = () => {
        if (!couponCode) return;
        const coupon = coupons.find(c => c.code === couponCode.toUpperCase() && c.isActive);
        if (!coupon) return alert("Invalid or inactive coupon code.");

        setAppliedCoupon(coupon);
    };

    const filteredCoupons = coupons.filter(c =>
        c.code.toLowerCase().includes(couponCode.toLowerCase()) && c.isActive
    );

    const selectedCustomer = customers.find((c) => c._id === customerId);

    const handleAddItem = (e?: React.MouseEvent) => {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        setItems((prev) => [...prev, createLineItem()]);
    };

    const handleRemoveItem = (idToRemove: string, e?: React.MouseEvent) => {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        setItems((prev) => prev.filter((it) => it.id !== idToRemove));
    };

    const handleItemChange = (id: string, field: string, value: any) => {
        setItems((prev) =>
            prev.map((it) => {
                if (it.id !== id) return it;
                if (field === "menuEntryId") {
                    const selectedMenu = menuItems.find((m) => m._id === value);
                    if (selectedMenu) {
                        return {
                            ...it,
                            menuEntryId: value,
                            name: selectedMenu.name,
                            price: selectedMenu.price,
                            _menuOpenTrigger: 0,
                        };
                    }
                }
                return { ...it, [field]: value };
            })
        );
    };

    const getInvoiceFile = async (data: any): Promise<File> => {
        const { buildInvoicePdfDoc } = await import("@/lib/pdf/generate-invoice-pdf");
        const customer = customers.find((c) => c._id === data.customerId);

        // Fetch logo on demand if not already base64 (to avoid blocking mount)
        let currentLogoBase64 = logoBase64;
        if (!currentLogoBase64 && initialUser?.logoUrl) {
            const res = await getLogoBase64(initialUser.logoUrl);
            if (res.success && res.base64) {
                currentLogoBase64 = res.base64;
                setLogoBase64(res.base64);
            }
        }

        const doc = buildInvoicePdfDoc({
            invoice: {
                _id: data._id || "NEW",
                items: data.items,
                totalAmount: data.totalAmount,
                discountAmount: data.discountAmount,
                couponCode: data.couponCode,
                paymentType: data.paymentType,
                comment: data.comment,
                date: data.date ? new Date(data.date) : getSelectedDateObj(invoiceDate),
                status: 'Paid',
                customer: customer ? {
                    name: customer.name,
                    phoneNumber: customer.phoneNumber,
                    address: customer.address,
                } : null,
            },
            business: {
                name: initialUser?.businessName || "Primebake",
                logoBase64: currentLogoBase64,
            },
        });

        const blob = doc.output("blob");
        const filename = `invoice_${customer?.name?.replace(/\s+/g, "_") || "customer"}_${Date.now()}.pdf`;
        return new File([blob], filename, { type: "application/pdf" });
    };

    const generatePDF = async (data: any) => {
        const file = await getInvoiceFile(data);
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setHasDownloaded(true);
    };

    const printPDF = async (data: any) => {
        const file = await getInvoiceFile(data);
        const url = URL.createObjectURL(file);

        const iframe = document.createElement("iframe");
        iframe.style.display = "none";
        iframe.src = url;
        document.body.appendChild(iframe);

        iframe.onload = () => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            setTimeout(() => {
                document.body.removeChild(iframe);
                URL.revokeObjectURL(url);
            }, 2000);
        };
        setHasDownloaded(true);
    };

    const buildInvoiceMessage = () => {
        if (!successData) return "";

        const customer = customers.find((c) => c._id === successData.customerId);
        const businessName = initialUser?.businessName || "Primebake";
        const customerName = customer?.name || "Customer";
        const totalAmount = `₹${Number(successData.totalAmount || 0).toFixed(2)}`;
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const digitalBillUrl = `${origin}/public/invoice/${invoiceId}`;
        const directPdfUrl = `${origin}/api/invoices/${invoiceId}/download`;

        let itemDetailText = "";
        successData.items?.forEach((item: any) => {
            const desc = item.description ? ` (${item.description})` : "";
            itemDetailText += `- ${item.name}${desc} x${item.quantity} = ₹${(item.price * item.quantity).toFixed(2)}\n`;
        });

        let text = "";
        if (initialUser?.whatsappTemplate) {
            text = initialUser.whatsappTemplate
                .replace(/{customer_name}/g, customerName)
                .replace(/{total_amount}/g, totalAmount)
                .replace(/{invoice_url}/g, digitalBillUrl)
                .replace(/{business_name}/g, businessName)
                .replace(/{item_list}/g, itemDetailText.trim());
        } else {
            text = `*Invoice from ${businessName}*\n`;
            text += `Hello ${customerName}, thank you for your order! 🙏\n\n`;
            text += `*Details:*\n${itemDetailText}`;
            if (successData.comment) {
                text += `\n*Note:* ${successData.comment}\n`;
            }
            text += `\n*Total Amount:* ${totalAmount}\n\n`;
            text += `📄 *Download Official PDF:* ${directPdfUrl}\n`;
            text += `📱 *View Digital Bill:* ${digitalBillUrl}\n\n`;
            text += `Thank you for choosing ${businessName}!`;
        }
        return text;
    };

    const handleSubmit = async () => {
        if (items.length === 0 || items.some((i) => !i.menuEntryId)) {
            alert("Please add at least one valid item.");
            return;
        }

        setLoading(true);
        const invoiceData = {
            customerId,
            items,
            totalAmount: grandTotal,
            discountAmount,
            couponCode: getDiscountDescription() || appliedCoupon?.code,
            comment,
            paymentType,
            date: getSelectedDateObj(invoiceDate).toISOString(),
            holdId: resumedHoldId || undefined,
        };

        const res = await createInvoice(invoiceData);
        if (res.success) {
            setInvoiceId(res.invoiceId);
            setSuccessData(invoiceData);

            // Direct Server-Side Upload to S3 (Guaranteed backup without browser CORS issues)
            try {
                const file = await getInvoiceFile(invoiceData);
                const reader = new FileReader();
                const fileBase64 = await new Promise<string>((resolve, reject) => {
                    reader.onload = () => resolve(reader.result as string);
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });

                const uploadRes = await uploadFileDirect({
                    invoiceId: res.invoiceId,
                    fileBase64,
                    filename: `invoices/${res.invoiceId}.pdf`,
                    contentType: "application/pdf"
                });

                if (uploadRes.success && uploadRes.publicUrl) {
                    setPdfUrl(uploadRes.publicUrl);
                } else {
                    console.warn("Direct upload notice:", uploadRes.error);
                }
            } catch (uploadErr: any) {
                console.error("Auto S3 Upload failed:", uploadErr);
            }
        } else {
            alert(res.error);
        }
        setLoading(false);
    };

    if (successData) {
        const customer = customers.find((c) => c._id === successData.customerId);
        const isGuest = !successData.customerId || customer?.name?.toLowerCase() === "guest";
        const normalizedPhone = normalizeWhatsAppPhone(customer?.phoneNumber);
        const messageText = buildInvoiceMessage();
        const encodedMessage = encodeURIComponent(messageText);
        const customerWhatsAppUrl = normalizedPhone ? `https://api.whatsapp.com/send?phone=${normalizedPhone}&text=${encodedMessage}` : null;
        const chooseContactWhatsAppUrl = `https://api.whatsapp.com/send?text=${encodedMessage}`;
        const shortId = invoiceId ? invoiceId.slice(-6).toUpperCase() : "";

        const handleCopy = async () => {
            try {
                await navigator.clipboard.writeText(messageText);
                setCopiedText(true);
                setTimeout(() => setCopiedText(false), 2500);
            } catch (err) {
                console.error("Clipboard copy error:", err);
            }
        };

        const resetForm = () => {
            setSuccessData(null);
            setIsPreview(false);
            setItems([]);
            setCustomerId("");
            setComment("");
            setInvoiceDate(getTodayInputFormat());
            setHasDownloaded(false);
            setCopiedText(false);
            setResumedHoldId(null);
            setResumedHoldReference("");
            router.replace("/invoice/create");
        };

        return (
            <div className="bg-white p-6 md:p-10 rounded-3xl shadow-xl border border-emerald-100 text-center space-y-6 max-w-2xl mx-auto animate-in fade-in zoom-in duration-300 relative">
                <button
                    onClick={resetForm}
                    className="absolute top-6 left-6 text-gray-400 hover:text-gray-800 text-xs font-bold flex items-center gap-1.5 transition-colors py-1 px-2.5 rounded-lg hover:bg-slate-100"
                >
                    <ArrowLeft size={15} /> Back
                </button>

                {/* Celebration Icon */}
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner border border-emerald-100">
                    <CheckCircle size={36} />
                </div>

                {/* Header */}
                <div className="space-y-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full">
                        Invoice #{shortId} Ready
                    </span>
                    <h2 className="text-3xl font-black text-gray-900 pt-2">
                        ₹{Number(successData.totalAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h2>
                    <p className="text-xs font-semibold text-gray-500">
                        {isGuest ? (
                            <span>Guest Customer • Cash Sale</span>
                        ) : (
                            <span>{customer?.name} {customer?.phoneNumber ? `(+91 ${customer.phoneNumber.replace(/\D/g, '').slice(-10)})` : ''} • {paymentType}</span>
                        )}
                    </p>
                </div>

                {/* Dispatch Options */}
                <div className="space-y-3 pt-2 text-left">
                    {/* 1. Direct WhatsApp to Customer (if customer phone available) */}
                    {customerWhatsAppUrl && (
                        <a
                            href={customerWhatsAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center justify-between p-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl shadow-lg shadow-emerald-600/20 transition-all active:scale-[0.98] border border-emerald-500"
                        >
                            <div className="flex items-center gap-3.5">
                                <div className="w-11 h-11 bg-white/20 rounded-xl flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform">
                                    <MessageCircle size={24} />
                                </div>
                                <div>
                                    <h4 className="font-black text-sm tracking-tight text-white flex items-center gap-2">
                                        Send to Customer on WhatsApp
                                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-white/25 rounded-md">Direct</span>
                                    </h4>
                                    <p className="text-xs text-emerald-100 font-medium">
                                        Opens WhatsApp chat with {customer?.name} ({customer?.phoneNumber})
                                    </p>
                                </div>
                            </div>
                            <ChevronRight size={20} className="text-emerald-200 group-hover:translate-x-1 transition-transform" />
                        </a>
                    )}

                    {/* 2. Choose WhatsApp Contact (Vijay Bhai's explicit request) */}
                    <a
                        href={chooseContactWhatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between p-4 bg-slate-50 hover:bg-emerald-50/50 text-slate-800 hover:text-emerald-900 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 transition-all active:scale-[0.98]"
                    >
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Users size={22} />
                            </div>
                            <div>
                                <h4 className="font-black text-sm tracking-tight text-slate-900 group-hover:text-emerald-950">
                                    Send to Selected Contact on WhatsApp
                                </h4>
                                <p className="text-xs text-slate-500 group-hover:text-emerald-700 font-medium">
                                    Opens WhatsApp chat picker to forward to any contact or group
                                </p>
                            </div>
                        </div>
                        <ChevronRight size={20} className="text-slate-400 group-hover:translate-x-1 transition-transform" />
                    </a>

                    {/* 3. Utility Actions Row: Download PDF, Print, Copy Message */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                        <button
                            type="button"
                            onClick={() => generatePDF(successData)}
                            className="flex items-center justify-center gap-2 py-3 px-3 bg-white border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 text-slate-700 hover:text-blue-700 rounded-xl font-bold text-xs transition-all shadow-sm active:scale-95"
                        >
                            <FileDown size={16} className="text-blue-600" />
                            <span>Download PDF</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => printPDF(successData)}
                            className="flex items-center justify-center gap-2 py-3 px-3 bg-white border border-slate-200 hover:border-slate-800 hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl font-bold text-xs transition-all shadow-sm active:scale-95"
                        >
                            <Printer size={16} className="text-slate-600" />
                            <span>Print Bill</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleCopy}
                            className={`flex items-center justify-center gap-2 py-3 px-3 border rounded-xl font-bold text-xs transition-all shadow-sm active:scale-95 ${copiedText ? 'bg-emerald-50 border-emerald-500 text-emerald-800' : 'bg-white border-slate-200 hover:border-slate-400 text-slate-700'}`}
                        >
                            {copiedText ? (
                                <>
                                    <Check size={16} className="text-emerald-600" />
                                    <span>Copied!</span>
                                </>
                            ) : (
                                <>
                                    <Copy size={16} className="text-slate-500" />
                                    <span>Copy Bill Text</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Footer Next Order */}
                <div className="pt-2 border-t border-slate-100">
                    <button
                        onClick={resetForm}
                        className="w-full py-3.5 px-4 bg-slate-900 hover:bg-black text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm active:scale-95"
                    >
                        <Plus size={16} /> Create Another Invoice
                    </button>
                </div>
            </div>
        );
    }

    if (isPreview) {
        return (
            <div className="space-y-6 bg-white p-4 md:p-8 rounded-lg shadow-sm border border-gray-100 max-w-4xl mx-auto">
                <div className="flex justify-between items-center border-b pb-4">
                    <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <Eye className="text-blue-500" /> Invoice Preview
                    </h2>
                    <button
                        onClick={() => setIsPreview(false)}
                        className="text-blue-600 hover:text-blue-800 flex items-center gap-1 text-sm font-medium"
                    >
                        <Edit2 size={16} /> Edit Details
                    </button>
                </div>

                {/* Invoice Header Branding */}
                <div className="flex justify-between items-start py-6 border-b border-gray-50">
                    <div className="flex items-center gap-4">
                        <img
                            src={initialUser?.logoUrl || "/primebake-logo.png"}
                            alt={initialUser?.businessName || "Primebake"}
                            className="w-16 h-16 object-contain rounded-xl bg-white p-1.5 shadow-sm border border-gray-100"
                        />
                        <div>
                            <h3 className="text-2xl font-black text-gray-900 tracking-tight">{initialUser?.businessName || "Primebake"}</h3>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-0.5">Official Invoice & Receipt</p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-4">
                    <div className="space-y-1">
                        <h3 className="text-xs font-bold text-gray-400 uppercase">Billing To</h3>
                        <p className="text-lg font-bold text-gray-800">{selectedCustomer?.name || "Guest"}</p>
                        <p className="text-sm text-gray-600">{selectedCustomer?.phoneNumber}</p>
                        <p className="text-sm text-gray-600">{selectedCustomer?.address}</p>
                    </div>
                    <div className="md:text-right space-y-1">
                        <h3 className="text-xs font-bold text-gray-400 uppercase">Invoice Date</h3>
                        <p className="text-gray-800 font-medium">
                            {getSelectedDateObj(invoiceDate).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                            })}
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b-2 border-gray-100">
                                <th className="py-3 font-bold text-gray-600">Item</th>
                                <th className="py-3 font-bold text-gray-600 text-center">Qty</th>
                                <th className="py-3 font-bold text-gray-600 text-right">Price</th>
                                <th className="py-3 font-bold text-gray-600 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, idx) => (
                                <tr key={idx} className="border-b border-gray-50">
                                    <td className="py-4 text-gray-800 font-medium">
                                        <div className="font-bold text-gray-900">{item.name}</div>
                                        {item.description && (
                                            <div className="mt-1 text-xs text-slate-700 font-semibold bg-slate-100 border border-slate-200/80 rounded-lg px-2.5 py-1 inline-block">
                                                {item.description}
                                            </div>
                                        )}
                                    </td>
                                    <td className="py-4 text-gray-600 text-center">{item.quantity}</td>
                                    <td className="py-4 text-gray-600 text-right">₹{item.price.toFixed(2)}</td>
                                    <td className="py-4 text-gray-800 font-bold text-right">
                                        ₹{(item.price * item.quantity).toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr className="border-t border-gray-100">
                                <td colSpan={3} className="py-3 text-right font-bold text-gray-500 text-sm">Subtotal</td>
                                <td className="py-3 text-right font-bold text-gray-800 text-sm">₹{totalAmount.toFixed(2)}</td>
                            </tr>
                            {discountAmount > 0 && (
                                <tr className="text-emerald-600 font-bold text-sm">
                                    <td colSpan={3} className="py-2 text-right">
                                        Discount {getDiscountDescription() ? `(${getDiscountDescription()})` : ''}
                                    </td>
                                    <td className="py-2 text-right font-black">-₹{discountAmount.toFixed(2)}</td>
                                </tr>
                            )}
                            <tr className="border-t-2 border-gray-200">
                                <td colSpan={3} className="py-3 text-right text-xl font-black text-gray-900">Grand Total</td>
                                <td className="py-3 text-right text-3xl font-black text-blue-600">{grandTotal < 0 ? `-₹${Math.abs(grandTotal).toFixed(2)}` : `₹${grandTotal.toFixed(2)}`}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>

                {comment && (
                    <div className="bg-gray-50 p-4 rounded-md">
                        <h4 className="text-xs font-bold text-gray-400 uppercase mb-1">Notes / Comment</h4>
                        <p className="text-sm text-gray-700 italic">"{comment}"</p>
                    </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t">
                    <button
                        type="button"
                        onClick={() => setIsHoldModalOpen(true)}
                        className="py-2 px-5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-md text-sm font-bold flex items-center justify-center gap-2 transition-all"
                    >
                        <PauseCircle size={16} /> Hold Bill Instead
                    </button>
                    <button
                        onClick={() => setIsPreview(false)}
                        className="py-2 px-6 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Back & Edit
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={loading}
                        className="py-2 px-8 bg-blue-600 text-white rounded-md text-sm font-bold shadow-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {loading ? "Saving..." : (resumedHoldId ? "Confirm & Finalize Resumed Bill" : "Confirm & Save Invoice")}
                    </button>
                </div>
            </div>
        );
    }

    const handleCustomerAdded = (newCustomer: any) => {
        setCustomers(prev => [...prev, newCustomer]);
        setCustomerId(newCustomer._id);
    };

    return (
        <div className="relative">
            <AddCustomerModal
                isOpen={isCustomerModalOpen}
                onClose={() => setIsCustomerModalOpen(false)}
                onSuccess={handleCustomerAdded}
            />

            <CreateCategoryModal
                isOpen={isCategoryModalOpen}
                onClose={() => setIsCategoryModalOpen(false)}
                onSuccess={(newCat: any) => {
                    setCategories(prev => [...prev, newCat].sort((a, b) => a.name.localeCompare(b.name)));
                }}
            />

            {/* Line Item Customization & Description Modal */}
            {descriptionModalItemId !== null && activeDescriptionItem && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <div 
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => setDescriptionModalItemId(null)}
                    />
                    <div className="relative bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-lg w-full p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-200 z-10">
                        <div className="flex items-start justify-between pb-3 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl">
                                    <FileText size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-gray-900 tracking-tight">Item Description</h3>
                                    <p className="text-xs text-gray-500 font-medium">
                                        {activeDescriptionItem.name || "Selected Item"}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDescriptionModalItemId(null)}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="space-y-3">
                            <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">
                                Custom Note / Real-Time Specifications
                            </label>
                            <textarea
                                autoFocus
                                rows={4}
                                value={descriptionText}
                                onChange={(e) => setDescriptionText(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                        e.preventDefault();
                                        handleSaveDescription();
                                    }
                                }}
                                placeholder="e.g., Custome cake Unicorn 1.5 kg, eggless, chocolate truffle..."
                                className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all placeholder:text-gray-400 resize-none"
                            />

                            {/* Quick Presets Pills */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Quick suggestions</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        "Custom cake Unicorn 1.5 kg",
                                        "Eggless",
                                        "1 kg",
                                        "1.5 kg",
                                        "2 kg",
                                        "Chocolate Truffle",
                                        "Heart Shape",
                                        "Special Message"
                                    ].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => {
                                                setDescriptionText(prev => prev ? `${prev}, ${preset}` : preset);
                                            }}
                                            className="text-[11px] font-bold px-2.5 py-1 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 text-gray-600 rounded-lg transition-colors"
                                        >
                                            + {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                            <button
                                type="button"
                                onClick={() => setDescriptionModalItemId(null)}
                                className="px-5 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl text-xs font-bold transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveDescription}
                                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 active:scale-95"
                            >
                                Save Description
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Top Toolbar / Status Indicators */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                <div className="flex items-center gap-2">
                    {heldCount > 0 && (
                        <Link
                            href="/on-hold"
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-2xl text-xs font-bold transition-all shadow-2xs group"
                        >
                            <PauseCircle size={15} className="text-amber-600 group-hover:scale-110 transition-transform" />
                            <span>{heldCount} Bill{heldCount === 1 ? '' : 's'} on Hold</span>
                            <ChevronRight size={13} className="text-amber-500" />
                        </Link>
                    )}
                </div>

                {items.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setIsHoldModalOpen(true)}
                        disabled={isHolding}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-2xl text-xs font-bold transition-all shadow-2xs active:scale-95"
                    >
                        <PauseCircle size={15} className="text-amber-600" />
                        <span>Hold Current Bill</span>
                    </button>
                )}
            </div>

            {/* Resumed Bill Banner */}
            {resumedHoldId && (
                <div className="mb-6 p-4 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-amber-300 rounded-3xl shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3 duration-300">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm shadow-amber-500/30">
                            <PauseCircle size={22} className="stroke-[2.5]" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-black uppercase tracking-wider bg-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full">
                                    Resumed From On-Hold
                                </span>
                                {resumedHoldReference && (
                                    <span className="text-xs font-bold text-amber-950">
                                        Ref: {resumedHoldReference}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-amber-800 font-medium mt-0.5">
                                You are completing this held bill. Saving and confirming will automatically finalize the invoice and remove it from On-Hold.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                            type="button"
                            onClick={handleClearResumedBill}
                            className="px-3.5 py-2 text-xs font-bold text-amber-900 hover:text-red-700 hover:bg-amber-100 rounded-xl transition-all border border-amber-200 flex items-center gap-1.5"
                        >
                            <X size={14} /> Cancel & Start Fresh Bill
                        </button>
                    </div>
                </div>
            )}

            {/* Hold Notification toast/banner */}
            {holdNotification && (
                <div className={`mb-6 p-4 rounded-2xl border flex items-center justify-between gap-3 text-sm font-bold shadow-xs animate-in fade-in duration-300 ${
                    holdNotification.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                }`}>
                    <div className="flex items-center gap-2.5">
                        <CheckCircle size={18} className="text-emerald-600" />
                        <span>{holdNotification.message}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setHoldNotification(null)}
                        className="text-gray-400 hover:text-gray-600 p-1"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    setIsPreview(true);
                }}
                className="space-y-10"
            >
                {/* Header Section */}
                <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-8 relative">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50/50 rounded-full -mr-16 -mt-16 blur-3xl pointer-events-none" />

                    <div className="space-y-6">
                        <div className="flex items-end gap-3">
                            <div className="flex-1">
                                <CustomerSelector
                                    customers={customers}
                                    selectedId={customerId}
                                    onSelect={setCustomerId}
                                    onAddNew={() => setIsCustomerModalOpen(true)}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsCustomerModalOpen(true)}
                                className="h-[46px] px-4 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white border border-blue-100 rounded-xl font-bold flex items-center gap-2 transition-all active:scale-95"
                                title="Add New Customer"
                            >
                                <UserPlus size={18} />
                                <span className="hidden sm:inline text-sm">New</span>
                            </button>
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="relative space-y-2">
                            <div className="flex items-center justify-between">
                                <label className="block text-sm font-bold text-gray-700 flex items-center gap-2">
                                    <Calendar size={14} className="text-blue-600" />
                                    <span>Invoice Date</span>
                                </label>
                                {(() => {
                                    const todayStr = getTodayInputFormat();
                                    const yesterdayStr = getYesterdayInputFormat();
                                    const isToday = invoiceDate === todayStr;
                                    const isYesterday = invoiceDate === yesterdayStr;
                                    return (
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-tight inline-flex items-center gap-1 ${
                                            isToday
                                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                : isYesterday
                                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                                : 'bg-purple-100 text-purple-800 border border-purple-200'
                                        }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${
                                                isToday ? 'bg-emerald-500' : isYesterday ? 'bg-amber-500' : 'bg-purple-500'
                                            }`} />
                                            {isToday ? 'Current (Today)' : isYesterday ? 'Yesterday' : 'Custom Date'}
                                        </span>
                                    );
                                })()}
                            </div>

                            <div className="relative">
                                <input
                                    type="date"
                                    value={invoiceDate}
                                    onChange={(e) => setInvoiceDate(e.target.value)}
                                    className="block w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-bold text-gray-900 shadow-sm outline-none transition-all cursor-pointer hover:border-gray-300"
                                    title="Choose invoice date"
                                />
                            </div>

                            {/* Quick selection chips for mobile, tablet, and desktop */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                                <button
                                    type="button"
                                    onClick={() => setInvoiceDate(getTodayInputFormat())}
                                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all active:scale-95 ${
                                        invoiceDate === getTodayInputFormat()
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                    }`}
                                >
                                    Today
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setInvoiceDate(getYesterdayInputFormat())}
                                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all active:scale-95 ${
                                        invoiceDate === getYesterdayInputFormat()
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                    }`}
                                >
                                    Yesterday
                                </button>
                                {invoiceDate !== getTodayInputFormat() && (
                                    <button
                                        type="button"
                                        onClick={() => setInvoiceDate(getTodayInputFormat())}
                                        className="text-xs text-blue-600 hover:underline font-semibold ml-auto"
                                    >
                                        Reset to Today
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="relative">
                            <label className="block text-sm font-bold text-gray-700 mb-1 flex items-center gap-2">
                                <CreditCard size={14} className="text-gray-400" />
                                Payment Mode
                            </label>
                            <select
                                value={paymentType}
                                onChange={(e) => setPaymentType(e.target.value as any)}
                                className="block w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-bold text-gray-900 shadow-sm outline-none"
                            >
                                <option value="Cash">Cash</option>
                                <option value="Card">Card</option>
                                <option value="UPI">UPI</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Items Section */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100">
                    <div className="sticky top-0 z-20 px-6 py-4 border-b border-gray-100 bg-white/95 backdrop-blur-md rounded-t-3xl flex items-center justify-between shadow-xs">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-100">
                                <ShoppingBag size={18} />
                            </div>
                            <div>
                                <h3 className="text-lg font-black text-gray-900 tracking-tight">Service Items</h3>
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                                    {items.length} Item{items.length === 1 ? '' : 's'} {items.length > 0 ? `· ₹${totalAmount.toFixed(2)}` : '· Pricing & Quantity'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleAddItem}
                                className="flex items-center gap-2 py-2 px-4 sm:px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs transition-all shadow-md shadow-blue-500/20 active:scale-95"
                            >
                                <Plus size={16} /> Add Item
                            </button>
                        </div>
                    </div>

                    <div className="p-6">
                        {items.length === 0 ? (
                            <div className="text-center py-16 border-2 border-dashed border-gray-100 rounded-3xl bg-gray-50/50 space-y-3 cursor-pointer hover:bg-gray-50 transition-colors" onClick={(e) => handleAddItem(e)}>
                                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center mx-auto">
                                    <Plus className="text-gray-300" size={32} />
                                </div>
                                <div>
                                    <p className="text-sm font-bold text-gray-400">Your invoice is empty</p>
                                    <p className="text-[10px] text-gray-400 uppercase tracking-widest">Click 'Add Item' to begin billing</p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {items.map((item, index) => (
                                    <div
                                        key={item.id}
                                        className="group relative flex flex-col p-4 sm:p-6 border border-gray-100 rounded-2xl bg-white hover:border-blue-200 hover:shadow-md hover:shadow-blue-50/50 transition-all animate-in fade-in slide-in-from-left-4 duration-300"
                                        style={{ zIndex: items.length - index }}
                                    >
                                        <div className="flex flex-col md:flex-row gap-4 sm:gap-6 items-stretch md:items-start">
                                            <div className="flex-1 space-y-1.5 min-w-[150px]">
                                                <div className="flex justify-between items-center">
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Category</label>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCategoryModalOpen(true)}
                                                        className="text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 bg-blue-50 px-2 py-0.5 rounded-md transition-colors"
                                                    >
                                                        <Plus size={10} /> New
                                                    </button>
                                                </div>
                                                <div className="relative">
                                                    <CategorySelector
                                                        categories={categories}
                                                        selectedId={item.categoryId || ""}
                                                        onSelect={(name) => {
                                                            setItems((prev) =>
                                                                prev.map((it) => {
                                                                    if (it.id !== item.id) return it;
                                                                    return {
                                                                        ...it,
                                                                        categoryId: name,
                                                                        menuEntryId: "",
                                                                        name: "",
                                                                        price: 0,
                                                                        _menuOpenTrigger: Date.now(),
                                                                    };
                                                                })
                                                            );
                                                        }}
                                                    />
                                                </div>
                                            </div>

                                            <div className="flex-1 space-y-1.5 min-w-[200px]">
                                                <div className="flex justify-between items-center">
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Select Menu Item</label>
                                                    <button
                                                        type="button"
                                                        onClick={() => openDescriptionModal(item.id)}
                                                        className="text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md transition-colors"
                                                        title="Add or edit item description / customization notes"
                                                    >
                                                        <Plus size={10} /> {item.description ? "Edit Note" : "Description"}
                                                    </button>
                                                </div>
                                                <MenuSelector
                                                    menuItems={item.categoryId ? menuItems.filter(m => m.category?.toLowerCase().trim() === item.categoryId.toLowerCase().trim()) : menuItems}
                                                    selectedId={item.menuEntryId}
                                                    onSelect={(id: string, name: string, price: number) => {
                                                        const isSpecialOrOpenItem = name.toLowerCase().includes("open item") || name.toLowerCase().includes("custom");
                                                        setItems((prev) =>
                                                            prev.map((it) => {
                                                                if (it.id !== item.id) return it;
                                                                return {
                                                                    ...it,
                                                                    menuEntryId: id,
                                                                    name: name,
                                                                    price: price,
                                                                    _menuOpenTrigger: 0,
                                                                };
                                                            })
                                                        );
                                                        if (isSpecialOrOpenItem && !item.description) {
                                                            openDescriptionModal(item.id);
                                                        }
                                                    }}
                                                    forceOpenTrigger={item._menuOpenTrigger}
                                                />
                                            </div>

                                            <div className="flex gap-2 md:gap-4 items-end w-full md:w-auto">
                                                <div className="flex-1 min-w-[80px] md:w-32 md:flex-none space-y-1.5">
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Unit Price</label>
                                                    <div className="relative">
                                                        <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">₹</span>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            value={item.price === 0 ? "" : item.price}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                handleItemChange(item.id, "price", val === "" ? 0 : parseFloat(val));
                                                            }}
                                                            onFocus={(e) => e.target.select()}
                                                            className="block w-full pl-6 sm:pl-8 pr-2 sm:pr-4 h-[46px] border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-black text-gray-900 bg-white outline-none transition-shadow"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="w-[100px] sm:w-[120px] md:w-32 shrink-0 space-y-1.5">
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Quantity</label>
                                                    <div className="flex items-center bg-white border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition-all shadow-sm">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleItemChange(item.id, "quantity", Math.max(1, item.quantity - 1))}
                                                            className="w-8 sm:w-10 h-[46px] flex justify-center items-center bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors border-r border-gray-200 shrink-0"
                                                        >
                                                            <Minus size={14} strokeWidth={3} />
                                                        </button>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            value={item.quantity === 0 ? "" : item.quantity}
                                                            onChange={(e) => {
                                                                const val = parseInt(e.target.value);
                                                                handleItemChange(item.id, "quantity", isNaN(val) ? 0 : val);
                                                            }}
                                                            onBlur={(e) => {
                                                                if (!e.target.value || parseInt(e.target.value) < 1) handleItemChange(item.id, "quantity", 1);
                                                            }}
                                                            onFocus={(e) => e.target.select()}
                                                            required
                                                            className="w-full text-center h-[46px] text-sm font-black text-gray-900 bg-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none min-w-0 px-0"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleItemChange(item.id, "quantity", item.quantity + 1)}
                                                            className="w-8 sm:w-10 h-[46px] flex justify-center items-center bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors border-l border-gray-200 shrink-0"
                                                        >
                                                            <Plus size={14} strokeWidth={3} />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Mobile Delete Button Inline */}
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleRemoveItem(item.id, e)}
                                                    className="md:hidden shrink-0 h-[46px] w-[46px] flex justify-center items-center text-red-400 hover:text-red-600 bg-red-50/50 hover:bg-red-100 rounded-xl transition-all border border-red-100 focus:ring-2 focus:ring-red-500 cursor-pointer"
                                                    title="Remove Item"
                                                >
                                                    <Trash2 size={18} strokeWidth={2.5} />
                                                </button>
                                            </div>

                                            <div className="hidden md:flex flex-col justify-end space-y-1.5 min-w-[100px] border-l border-gray-50 pl-6">
                                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1 text-right">Line Total</p>
                                                <div className="h-[46px] flex items-center justify-end">
                                                    <p className="text-lg font-black text-blue-600 tracking-tight">₹{((Number(item.price)||0) * (Number(item.quantity)||0)).toFixed(2)}</p>
                                                </div>
                                            </div>

                                            {/* Desktop View Delete Button */}
                                            <div className="hidden md:flex flex-col justify-end space-y-1.5">
                                                {/* Spacer to match the labels above inputs */}
                                                <div className="text-[10px] px-1 opacity-0">&nbsp;</div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleRemoveItem(item.id, e)}
                                                    className="h-[46px] w-[46px] flex justify-center items-center text-red-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all shrink-0 cursor-pointer"
                                                    title="Remove Item"
                                                >
                                                    <Trash2 size={20} strokeWidth={2.5} />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Description / Customization Row at the bottom of the line item */}
                                        {item.description ? (
                                            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between bg-blue-50/50 hover:bg-blue-50/80 rounded-xl px-3.5 py-2.5 transition-colors">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <FileText size={15} className="text-blue-600 shrink-0" />
                                                    <div className="min-w-0">
                                                        <span className="text-[10px] font-black text-blue-500 uppercase tracking-wider block">Description / Custom Note:</span>
                                                        <span className="text-xs font-bold text-gray-800 break-words">{item.description}</span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0 ml-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => openDescriptionModal(item.id)}
                                                        className="text-xs font-bold text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
                                                    >
                                                        <Edit3 size={12} /> Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveDescription(item.id)}
                                                        className="text-xs font-bold text-gray-400 hover:text-red-500 p-1"
                                                        title="Remove description"
                                                    >
                                                        <X size={13} />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="mt-2 pt-1 flex justify-start">
                                                <button
                                                    type="button"
                                                    onClick={() => openDescriptionModal(item.id)}
                                                    className="text-[11px] font-bold text-slate-400 hover:text-blue-600 flex items-center gap-1 px-1 transition-colors"
                                                >
                                                    <Plus size={12} /> Add item note / custom cake description
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {/* Dedicated Bottom Full-Width Add Item Button */}
                                <div className="pt-2">
                                    <button
                                        type="button"
                                        onClick={(e) => handleAddItem(e)}
                                        className="w-full py-3.5 px-4 bg-blue-50/70 hover:bg-blue-100/90 active:bg-blue-200/80 border-2 border-dashed border-blue-200 hover:border-blue-400 text-blue-700 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xs group"
                                    >
                                        <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                                            <Plus size={14} className="stroke-[3]" />
                                        </div>
                                        <span>+ Add Another Item</span>
                                        <span className="text-[11px] font-semibold text-blue-500/80 hidden sm:inline">
                                            ({items.length} item{items.length === 1 ? '' : 's'} currently in bill)
                                        </span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer and Totals */}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                    <div className="lg:col-span-3 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Info size={14} className="text-gray-400" />
                            <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Additional Terms or Remarks</h4>
                        </div>
                        <textarea
                            rows={5}
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            className="block w-full px-5 py-4 bg-gray-50 border border-gray-100 rounded-2xl shadow-inner focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-sm text-gray-800 placeholder:text-gray-300 outline-none"
                            placeholder="Add thank you note, payment details, or special instructions..."
                        ></textarea>

                        {/* Discount & Savings Section */}
                        <div className="border-t pt-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Percent size={15} className="text-blue-600" />
                                    <h4 className="text-[11px] font-black text-gray-700 uppercase tracking-wider">
                                        Discount & Offers
                                    </h4>
                                </div>
                                {discountAmount > 0 && (
                                    <span className="text-[11px] font-black text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1">
                                        <Check size={12} /> Total Savings: ₹{discountAmount.toFixed(2)}
                                    </span>
                                )}
                            </div>

                            {/* Direct Bill Discount Field */}
                            <div className="bg-gray-50/80 p-4 rounded-2xl border border-gray-100 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-700">Direct Bill Discount</span>
                                    <div className="flex bg-white rounded-xl p-0.5 border border-gray-200 shadow-sm text-xs font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setManualDiscountType('FIXED')}
                                            className={`px-3 py-1 rounded-lg transition-all ${
                                                manualDiscountType === 'FIXED'
                                                    ? 'bg-blue-600 text-white shadow-sm'
                                                    : 'text-gray-500 hover:text-gray-900'
                                            }`}
                                        >
                                            ₹ Flat
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setManualDiscountType('PERCENTAGE')}
                                            className={`px-3 py-1 rounded-lg transition-all ${
                                                manualDiscountType === 'PERCENTAGE'
                                                    ? 'bg-blue-600 text-white shadow-sm'
                                                    : 'text-gray-500 hover:text-gray-900'
                                            }`}
                                        >
                                            % Off
                                        </button>
                                    </div>
                                </div>

                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm pointer-events-none">
                                        {manualDiscountType === 'FIXED' ? '₹' : '%'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        placeholder={manualDiscountType === 'FIXED' ? 'Enter discount amount (e.g. 50)' : 'Enter discount percentage (e.g. 10)'}
                                        value={manualDiscountValue}
                                        onChange={(e) => setManualDiscountValue(e.target.value)}
                                        className="w-full pl-8 pr-16 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    />
                                    {manualDiscountValue && (
                                        <button
                                            type="button"
                                            onClick={() => setManualDiscountValue('')}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400 hover:text-red-500 transition-colors"
                                        >
                                            Clear
                                        </button>
                                    )}
                                </div>

                                {/* Quick Preset Buttons */}
                                <div className="flex items-center gap-1.5 pt-0.5">
                                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1">Quick:</span>
                                    {(manualDiscountType === 'PERCENTAGE' ? [5, 10, 15, 20] : [20, 50, 100, 200]).map((val) => (
                                        <button
                                            key={val}
                                            type="button"
                                            onClick={() => setManualDiscountValue(val.toString())}
                                            className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all ${
                                                manualDiscountValue === val.toString()
                                                    ? 'bg-blue-600 text-white shadow-sm'
                                                    : 'bg-white hover:bg-gray-100 text-gray-700 border border-gray-200'
                                            }`}
                                        >
                                            {manualDiscountType === 'PERCENTAGE' ? `${val}%` : `₹${val}`}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Store Coupon Code Section */}
                            <div className="space-y-2 pt-1">
                                <div className="flex items-center gap-1.5">
                                    <Tag size={13} className="text-gray-400" />
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Or Apply Promo Coupon</span>
                                </div>
                                <div className="flex gap-2 relative">
                                    <div className="flex-1 relative">
                                        <input
                                            type="text"
                                            placeholder="Search or enter coupon code..."
                                            value={couponCode}
                                            onChange={(e) => {
                                                setCouponCode(e.target.value);
                                                setIsCouponDropdownOpen(true);
                                            }}
                                            onFocus={() => setIsCouponDropdownOpen(true)}
                                            onBlur={() => setTimeout(() => setIsCouponDropdownOpen(false), 200)}
                                            className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold uppercase placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-blue-100 text-gray-900"
                                        />
                                        {isCouponDropdownOpen && (
                                            <div className="absolute z-50 bottom-full mb-2 left-0 right-0 bg-white border border-gray-100 rounded-2xl shadow-2xl max-h-40 overflow-y-auto divide-y divide-gray-50 animate-in slide-in-from-bottom-2 duration-200">
                                                {filteredCoupons.length > 0 ? (
                                                    filteredCoupons.map(c => (
                                                        <button
                                                            key={c._id}
                                                            type="button"
                                                            onClick={() => {
                                                                setCouponCode(c.code);
                                                                setAppliedCoupon(c);
                                                                setIsCouponDropdownOpen(false);
                                                            }}
                                                            className="w-full text-left p-3 hover:bg-gray-50 flex items-center justify-between text-sm font-bold"
                                                        >
                                                            <div>
                                                                <span className="text-blue-600 font-extrabold">{c.code}</span>
                                                                <span className="text-gray-400 text-xs ml-2">({c.type === 'PERCENTAGE' ? `${c.value}%` : `₹${c.value}`})</span>
                                                            </div>
                                                            <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-black">
                                                                {c.applicableTo === 'ALL' ? 'ALL ITEMS' : 'SPECIFIC'}
                                                            </span>
                                                        </button>
                                                    ))
                                                ) : (
                                                    <div className="p-4 text-center text-xs font-black text-gray-400 uppercase tracking-widest bg-gray-50/50">
                                                        No coupons found
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleApplyCoupon}
                                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition-all"
                                    >
                                        Apply
                                    </button>
                                </div>
                                {appliedCoupon && (
                                    <div className="flex items-center justify-between text-xs text-green-700 bg-green-50 px-3 py-1.5 rounded-xl border border-green-200 font-bold">
                                        <span className="flex items-center gap-1.5">
                                            <Check size={14} className="text-green-600" />
                                            Coupon {appliedCoupon.code} Applied ({appliedCoupon.type === 'PERCENTAGE' ? `${appliedCoupon.value}%` : `₹${appliedCoupon.value}`})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAppliedCoupon(null);
                                                setCouponCode('');
                                            }}
                                            className="text-gray-400 hover:text-red-500 text-[11px] underline"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-2 bg-gradient-to-br from-gray-900 to-gray-800 p-8 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col justify-between group">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full -mr-32 -mt-32 blur-3xl pointer-events-none group-hover:bg-blue-500/20 transition-colors duration-700" />

                        <div className="space-y-6 relative">
                            <div className="flex justify-between items-center text-gray-400">
                                <span className="text-xs font-black uppercase tracking-widest">Net Summary</span>
                                <CreditCard size={18} />
                            </div>

                            <div className="space-y-3 pb-6 border-b border-white/10">
                                <div className="flex justify-between text-gray-400 text-sm font-medium">
                                    <span>Subtotal</span>
                                    <span>₹{totalAmount.toFixed(2)}</span>
                                </div>
                                {manualDiscount > 0 && (
                                    <div className="flex justify-between text-emerald-400 text-sm font-black">
                                        <span>Direct Discount ({manualDiscountType === 'PERCENTAGE' ? `${parsedManual}%` : `₹${parsedManual}`})</span>
                                        <span>- ₹{manualDiscount.toFixed(2)}</span>
                                    </div>
                                )}
                                {couponDiscount > 0 && (
                                    <div className="flex justify-between text-emerald-400 text-sm font-black">
                                        <span>Coupon Discount ({appliedCoupon?.code})</span>
                                        <span>- ₹{couponDiscount.toFixed(2)}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-8 relative space-y-8">
                            <div className="flex justify-between items-end">
                                <div>
                                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">Grand Total</p>
                                    <p className="text-4xl font-black text-white tracking-tighter">{grandTotal < 0 ? `-₹${Math.abs(grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `₹${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</p>
                                </div>
                                <div className="bg-white/10 px-3 py-1 rounded-full backdrop-blur-md border border-white/10">
                                    <span className="text-[10px] font-bold text-white uppercase tracking-tighter">INR (₹)</span>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-3">
                                <button
                                    type="button"
                                    onClick={() => setIsHoldModalOpen(true)}
                                    disabled={items.length === 0 || isHolding}
                                    className="flex-1 py-4 px-4 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <PauseCircle size={18} className="text-amber-400" />
                                    <span>Hold Bill</span>
                                </button>
                                <button
                                    type="submit"
                                    disabled={items.length === 0}
                                    className="flex-[2] flex items-center justify-center gap-3 py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-black text-sm shadow-xl shadow-blue-900/40 transition-all active:scale-[0.98] disabled:opacity-50 disabled:grayscale group"
                                >
                                    <Eye size={20} className="group-hover:scale-110 transition-transform" />
                                    Generate & Preview Bill
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mobile Sticky Quick-Checkout Bar (< 768px) */}
                {items.length > 0 && (
                    <div className="md:hidden fixed bottom-20 left-3 right-3 z-30 bg-gray-900/95 backdrop-blur-md text-white p-3.5 px-4 rounded-2xl shadow-2xl border border-gray-700/80 flex items-center justify-between animate-in slide-in-from-bottom-4 duration-300">
                        <div>
                            <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">{items.length} item{items.length > 1 ? 's' : ''} added</p>
                            <p className="text-lg font-black text-white">{grandTotal < 0 ? `-₹${Math.abs(grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `₹${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsHoldModalOpen(true)}
                                disabled={isHolding}
                                className="p-2.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-xl font-bold text-xs transition-all active:scale-95"
                                title="Hold Bill"
                            >
                                <PauseCircle size={16} />
                            </button>
                            <button
                                type="submit"
                                className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-xs shadow-lg shadow-blue-900/50 transition-all active:scale-95"
                            >
                                <Eye size={15} /> Preview & Bill
                            </button>
                        </div>
                    </div>
                )}
            </form>

            {/* Put Bill on Hold Modal */}
            {isHoldModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => !isHolding && setIsHoldModalOpen(false)}
                    />
                    <div className="relative bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-md w-full p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-200 z-10">
                        <div className="flex items-start justify-between pb-3 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
                                    <PauseCircle size={22} className="stroke-[2.5]" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-gray-900 tracking-tight">Put Bill on Hold</h3>
                                    <p className="text-xs text-gray-500 font-medium">
                                        Temporarily park this bill to serve another customer
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={isHolding}
                                onClick={() => setIsHoldModalOpen(false)}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Order Summary Pill */}
                        <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-100/80 flex items-center justify-between text-xs">
                            <div>
                                <span className="font-bold text-gray-800 block">
                                    {selectedCustomer?.name || "Walk-in Guest"}
                                </span>
                                <span className="text-gray-500 font-medium">
                                    {items.length} item{items.length === 1 ? '' : 's'} in order
                                </span>
                            </div>
                            <div className="text-right">
                                <span className="text-base font-black text-gray-900 block">
                                    ₹{grandTotal.toFixed(2)}
                                </span>
                                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">
                                    {paymentType}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                                Hold Reference / Identifying Note <span className="text-gray-400 font-normal lowercase">(optional)</span>
                            </label>
                            <input
                                type="text"
                                autoFocus
                                value={holdReferenceInput}
                                onChange={(e) => setHoldReferenceInput(e.target.value)}
                                placeholder={selectedCustomer?.name ? `Customer: ${selectedCustomer.name}` : "e.g. Counter Table 4 / Blue Shirt / Hold 1"}
                                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all placeholder:text-gray-400"
                            />
                            <p className="text-[11px] text-gray-400">
                                This will help you easily identify the bill when you resume from the On-Hold list.
                            </p>
                        </div>

                        <div className="flex items-center gap-3 pt-2">
                            <button
                                type="button"
                                disabled={isHolding}
                                onClick={() => setIsHoldModalOpen(false)}
                                className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs sm:text-sm rounded-xl transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isHolding}
                                onClick={handleHoldBill}
                                className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                            >
                                {isHolding ? (
                                    <>
                                        <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Holding Bill...
                                    </>
                                ) : (
                                    <>
                                        <PauseCircle size={16} /> Confirm & Hold
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
