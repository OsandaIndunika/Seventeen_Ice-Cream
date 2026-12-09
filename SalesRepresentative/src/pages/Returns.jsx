import React, { useState } from "react";
import "./Returns.css";
import Sidebar from "../Components/Sidebar/Sidebar";
import Header from "../Components/Header/Header";
import {
    FaReply,
    FaCalendarAlt,
    FaStore,
    FaBox,
    FaPlus,
    FaTrash,
    FaTimes,
    FaCheck,
    FaSearch,
    FaChevronDown,
    FaHome,
    FaCube,
    FaMapMarkedAlt
} from "react-icons/fa";

const getTodayFormatted = () => {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = now.toLocaleString("en-US", { month: "short" });
    const year = now.getFullYear();
    return `${day} ${month}, ${year}`;
};

const INITIAL_HISTORY = [
    {
        id: "RET-0105",
        shop: "Meadow Mini Mart",
        loc: "18 Park Lane, Colombo 05",
        prod: "Classic Vanilla (500ml)\nStrawberry Swirl (500ml)",
        qty: "8 Tubs\n4 Tubs",
        date: "15 Oct, 2026",
        status: "Awaiting review",
        statusClass: "status-pending"
    },
    {
        id: "RET-0104",
        shop: "Harbour Stores",
        loc: "24 Lake Road, Nugegoda",
        prod: "Chocolate Bliss (100ml)",
        qty: "8 cups",
        date: "15 Oct, 2026",
        status: "Awaiting review",
        statusClass: "status-pending"
    },
    {
        id: "RET-0103",
        shop: "Hilltop Grocers",
        loc: "42 Hill Street, Kandy",
        prod: "Mint Chocolate (1l)",
        qty: "8 tubs",
        date: "15 Oct, 2026",
        status: "Reviewed",
        statusClass: "status-reviewed"
    },
    {
        id: "RET-0102",
        shop: "Orchard Corner",
        loc: "8 Orchard Lane, Nugegoda",
        prod: "Mango Sorbet (100ml)\nClassic Vanilla (500ml)",
        qty: "8 cups\n2 tubs",
        date: "15 Oct, 2026",
        status: "Reviewed",
        statusClass: "status-reviewed"
    },
    {
        id: "RET-0101",
        shop: "Meadow Mini Mart",
        loc: "18 Park Lane, Colombo 05",
        prod: "Strawberry Swirl (500ml)",
        qty: "4 tubs",
        date: "15 Oct, 2026",
        status: "Reviewed",
        statusClass: "status-reviewed"
    }
];

function Returns() {
    const [activeTab, setActiveTab] = useState("Returns");
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [userName] = useState("Sales Manager");

    const todayDate = getTodayFormatted();
    const [shopName, setShopName] = useState("Sunset Provisions");
    const [shopLocation, setShopLocation] = useState("24 Lake Road, Nugegoda");
    const [returnDate, setReturnDate] = useState(todayDate);
    const [returnReason, setReturnReason] = useState("Damaged packaging");
    const [receivingNote, setReceivingNote] = useState("Sales damaged in transit; set aside quality review.");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [returnItems, setReturnItems] = useState([
        { id: 1, product: "Classic Vanilla", pack: "Tub 500ml", quantity: "6" },
        { id: 2, product: "Strawberry Swirl", pack: "Tub-500ml", quantity: "4" }
    ]);

    const [historyList, setHistoryList] = useState(INITIAL_HISTORY);
    const [historySearch, setHistorySearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");

    const handleAddProduct = () => {
        const newItem = {
            id: Date.now(),
            product: "",
            pack: "",
            quantity: "1"
        };
        setReturnItems((prev) => [...prev, newItem]);
    };

    const handleDeleteProduct = async (id, productName) => {
        if (!window.confirm(`Are you sure you want to remove ${productName || "this product"}?`)) return;

        try {
            setReturnItems((prev) => prev.filter((item) => item.id !== id));
        } catch (error) {
            console.error("Failed to delete item from backend", error);
            alert("Could not delete item. Please try again.");
        }
    };

    const handleItemChange = (id, field, value) => {
        setReturnItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
        );
    };

    const handleClearEntry = () => {
        setShopName("");
        setShopLocation("");
        setReturnDate(getTodayFormatted());
        setReturnItems([]);
        setReturnReason("");
        setReceivingNote("");
    };

    const handleResetFormStatus = () => {
        if (returnItems.length === 0 && !returnReason && !receivingNote) {
            setShopName("Sunset Provisions");
            setShopLocation("24 Lake Road, Nugegoda");
            setReturnDate(getTodayFormatted());
            setReturnItems([
                { id: Date.now(), product: "Classic Vanilla", pack: "Tub 500ml", quantity: "6" }
            ]);
            setReturnReason("Damaged packaging");
            setReceivingNote("Sales damaged in transit; set aside quality review.");
        }
    };

    const appendReturnToHistory = () => {
        const nextNum = 105 + historyList.length - INITIAL_HISTORY.length + 1;
        const formattedRef = `RET-${String(nextNum).padStart(4, "0")}`;
        const productSummary = returnItems
            .map((item) => `${item.product || "Unnamed Item"} (${item.pack || "Standard"})`)
            .join("\n");
        const qtySummary = returnItems
            .map((item) => `${Number(item.quantity) || 1} packs`)
            .join("\n");

        const newRecord = {
            id: formattedRef,
            shop: shopName.trim() || "Unnamed Shop",
            loc: shopLocation.trim() || "Location not specified",
            prod: productSummary,
            qty: qtySummary,
            date: returnDate || getTodayFormatted(),
            status: "Awaiting review",
            statusClass: "status-pending"
        };

        setHistoryList((prev) => [newRecord, ...prev]);
    };

    const handleRecordReturn = async () => {
        if (!shopName.trim()) {
            alert("Please enter the shop name.");
            return;
        }
        if (!shopLocation.trim()) {
            alert("Please enter the shop location.");
            return;
        }
        if (returnItems.length === 0) {
            alert("Please add at least one product return.");
            return;
        }

        setIsSubmitting(true);

        const returnPayload = {
            shopName: shopName.trim(),
            location: shopLocation.trim(),
            date: returnDate || getTodayFormatted(),
            reason: returnReason,
            note: receivingNote,
            items: returnItems
        };

        try {
            // Replace with your real backend endpoint when ready
            const response = await fetch("https://api.yourdomain.com/returns", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(returnPayload)
            });

            if (!response.ok) {
                throw new Error(`Server responded with ${response.status}`);
            }

            appendReturnToHistory();
            alert("Return recorded successfully!");
            handleClearEntry();
        } catch (error) {
            console.error("Error recording return:", error);
            appendReturnToHistory();
            handleClearEntry();
            alert("Server unreachable — return recorded locally.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCycleStatusFilter = () => {
        setStatusFilter((prev) => {
            if (prev === "All") return "Awaiting review";
            if (prev === "Awaiting review") return "Reviewed";
            return "All";
        });
    };

    const handleToggleHistoryStatus = (id) => {
        setHistoryList((prev) =>
            prev.map((row) => {
                if (row.id !== id) return row;
                const nextIsReviewed = row.status !== "Reviewed";
                return {
                    ...row,
                    status: nextIsReviewed ? "Reviewed" : "Awaiting review",
                    statusClass: nextIsReviewed ? "status-reviewed" : "status-pending"
                };
            })
        );
    };

    const totalCurrentPacks = returnItems.reduce(
        (sum, item) => sum + (parseInt(item.quantity, 10) || 0),
        0
    );

    const uniqueShopsCount = new Set(historyList.map((row) => row.shop.toLowerCase())).size;

    const filteredHistory = historyList.filter((row) => {
        const query = historySearch.trim().toLowerCase();
        const matchesQuery =
            !query ||
            row.id.toLowerCase().includes(query) ||
            row.shop.toLowerCase().includes(query) ||
            row.loc.toLowerCase().includes(query) ||
            row.prod.toLowerCase().includes(query);

        const matchesStatus = statusFilter === "All" || row.status === statusFilter;
        return matchesQuery && matchesStatus;
    });

    const isUnsavedEntry =
        returnItems.length > 0 ||
        shopName.trim() !== "" ||
        shopLocation.trim() !== "" ||
        returnReason.trim() !== "" ||
        receivingNote.trim() !== "";

    return (
        <div className="app-container">
            <Sidebar
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                isMobileMenuOpen={isMobileMenuOpen}
                onCloseMobileMenu={() => setIsMobileMenuOpen(false)}
            />

            <div className="main-wrapper">
                <Header
                    title="Product Returns"
                    subtitle="HEAD OFFICE . SALES OPERATIONS"
                    userName={userName}
                    userRole="SALES & RETURNS"
                    isMobileMenuOpen={isMobileMenuOpen}
                    onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
                    leftIcon={<FaReply />}
                />

                <div className="workspace">
                    <div className="workspace-header">
                        <h1 className="page-title">Product Returns</h1>
                        <div className="date-badge">
                            <FaCalendarAlt />{todayDate}
                        </div>
                    </div>
                    <p className="workspace-desc">Receive products from shops and keep every return accounted for</p>

                    <section className="metrics-container">
                        <div className="metric-card">
                            <div className="metric-value-row">
                                <span className="metric-label">RECORDED RETURNS</span>
                                <FaReply />
                            </div>

                            <div className="metric-value-row">
                                <span className="metric-num">{String(historyList.length).padStart(2, "0")}</span>
                                <span className="metric-sub">{todayDate}</span>
                            </div>
                        </div>

                        <div className="metric-card">
                            <div className="metric-value-row">
                                <span className="metric-label">PACKS RETURNED</span>
                                <FaCube />
                            </div>

                            <div className="metric-value-row">
                                <span className="metric-num">{40 + totalCurrentPacks}</span>
                                <span className="metric-sub">{todayDate}</span>
                            </div>
                        </div>

                        <div className="metric-card">
                            <div className="metric-value-row">
                                <span className="metric-label">SHOPS WITH RETURNS</span>
                                <FaHome />
                            </div>

                            <div className="metric-value-row">
                                <span className="metric-num">{String(uniqueShopsCount).padStart(2, "0")}</span>
                                <span className="metric-sub">Across {uniqueShopsCount} locations</span>
                            </div>
                        </div>
                    </section>

                    <section className="card-section">
                        <div className="section-header-flex">
                            <h3 className="section-title">Record a Return</h3>
                            <button
                                type="button"
                                className="unresolved-badge"
                                onClick={handleResetFormStatus}
                            >
                                {isUnsavedEntry ? "Unsaved entry" : "Draft cleared"}
                            </button>
                        </div>
                        <p className="form-sub-text">
                            Enter the shop details and products recieved. All fields are required unless marked optional.
                        </p>

                        <div className="form-grid-row">
                            <div className="input-group">
                                <label className="input-label">SHOP NAME</label>
                                <div className="input-with-icon">
                                    <FaStore className="field-icon" />
                                    <input
                                        type="text"
                                        value={shopName}
                                        onChange={(e) => setShopName(e.target.value)}
                                        placeholder="Enter shop name"
                                        className="form-input"
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">SHOP LOCATION</label>
                                <div className="input-with-icon">
                                    <FaMapMarkedAlt className="field-icon" />
                                    <input
                                        type="text"
                                        value={shopLocation}
                                        onChange={(e) => setShopLocation(e.target.value)}
                                        placeholder="Enter shop address or location"
                                        className="form-input"
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">RETURN DATE</label>
                                <div className="input-with-icon">
                                    <FaCalendarAlt className="field-icon" />
                                    <input
                                        type="text"
                                        value={returnDate}
                                        onChange={(e) => setReturnDate(e.target.value)}
                                        className="form-input"
                                    />
                                </div>
                            </div>
                        </div>

                        <hr className="section-divider" />

                        <div className="return-products">
                            <div className="product-table">
                                <div className="products-table-header">
                                    <span className="col-product">RETURNED PRODUCT</span>
                                    <span className="col-pack">BATCH &amp; PACK SIZE</span>
                                    <span className="col-qty">QUANTITY</span>
                                    <span className="col-actions">ACTION</span>
                                </div>

                                {returnItems.map((item) => (
                                    <div className="product-row" key={item.id}>
                                        <div className="col-product item-flex">
                                            <FaBox className="item-icon" />
                                            <input
                                                type="text"
                                                value={item.product}
                                                onChange={(e) => handleItemChange(item.id, "product", e.target.value)}
                                                placeholder="Product name"
                                                className="table-input"
                                            />
                                        </div>
                                        <div className="col-pack">
                                            <input
                                                type="text"
                                                value={item.pack}
                                                onChange={(e) => handleItemChange(item.id, "pack", e.target.value)}
                                                placeholder="Pack size"
                                                className="table-input"
                                            />
                                        </div>
                                        <div className="col-qty">
                                            <input
                                                type="text"
                                                value={item.quantity}
                                                onChange={(e) => handleItemChange(item.id, "quantity", e.target.value)}
                                                className="table-input text-center"
                                            />
                                        </div>
                                        <div className="col-actions btn-group">
                                            <button
                                                type="button"
                                                className="icon-btn action-delete"
                                                onClick={() => handleDeleteProduct(item.id, item.product)}
                                                title="Delete item"
                                            >
                                                <FaTrash size={11} />
                                            </button>
                                        </div>
                                    </div>
                                ))}

                                <div className="table-footer">
                                    <button type="button" className="add-product-btn" onClick={handleAddProduct}>
                                        <FaPlus /> Add Product
                                    </button>

                                    <div className="description">
                                        Quantity = Number of individual packs
                                    </div>
                                </div>
                            </div>

                            <div className="return-details">
                                <div className="metric-value-row">
                                    <span className="metric-label">THIS RETURN</span>
                                </div>

                                <div className="metric-value-row">
                                    <span className="metric-num">{totalCurrentPacks}</span>
                                    <span className="metric-sub">packs . {returnItems.length} items</span>
                                </div>
                                <p className="return-summary-note">
                                    {returnItems.length} products from {shopName || "this shop"}. Not included in recorded totals yet.
                                </p>
                            </div>
                        </div>

                        <div className="bottom-form-row">
                            <div className="reason-col">
                                <label className="input-label">RETURN REASON</label>
                                <input
                                    type="text"
                                    value={returnReason}
                                    onChange={(e) => setReturnReason(e.target.value)}
                                    className="form-input"
                                />
                            </div>

                            <div className="note-col">
                                <label className="input-label">RECIEVING NOTE (OPTIONAL)</label>
                                <input
                                    type="text"
                                    value={receivingNote}
                                    onChange={(e) => setReceivingNote(e.target.value)}
                                    className="form-input"
                                />
                            </div>
                        </div>

                        <div className="footer-btn">
                            <div className="form-footer-note">
                                <span className="info-bullet"></span> Recorded under {shopName || "selected shop"}. Products will be restocked to inventory automatically
                            </div>

                            <div className="action-buttons-col">
                                <button type="button" className="btn-clear" onClick={handleClearEntry}>
                                    <FaTimes />Clear entry
                                </button>
                                <button
                                    type="button"
                                    className="btn-record"
                                    onClick={handleRecordReturn}
                                    disabled={isSubmitting}
                                >
                                    <FaCheck />{isSubmitting ? "Recording..." : "Record Return"}
                                </button>
                            </div>
                        </div>
                    </section>

                    <section className="card-section">
                        <div className="section-header-flex">
                            <h3 className="section-title">
                                Return History <span className="history-count-badge">{filteredHistory.length} returns</span>
                            </h3>
                        </div>

                        <div className="filter-row">
                            <div className="search-box">
                                <FaSearch className="search-icon" />
                                <input
                                    type="text"
                                    placeholder="Search shop, location or return reference"
                                    value={historySearch}
                                    onChange={(e) => setHistorySearch(e.target.value)}
                                    className="search-input"
                                />
                            </div>
                            <div className="filter-item date-filter">
                                <FaCalendarAlt className="filter-icon" /> {todayDate}
                            </div>
                            <button
                                type="button"
                                className="filter-item status-filter"
                                onClick={handleCycleStatusFilter}
                            >
                                <span>{statusFilter === "All" ? "All statuses" : statusFilter}</span>
                                <FaChevronDown className="dropdown-icon" />
                            </button>
                        </div>

                        <div className="history-table-scroll">
                            <div className="history-table-header">
                                <span className="col-ref">RETURN REF.</span>
                                <span className="col-shop">SHOP / LOCATION</span>
                                <span className="col-details">PRODUCT / PACK SIZE</span>
                                <span className="col-hist-qty">QUANTITY</span>
                                <span className="col-date">RETURN DATE</span>
                                <span className="col-status">STATUS</span>
                            </div>

                            {filteredHistory.map((row) => (
                                <div key={row.id} className="history-row">
                                    <span className="col-ref ref-id">{row.id}</span>
                                    <div className="col-shop">
                                        <div className="shop-name">{row.shop}</div>
                                        <div className="shop-location">{row.loc}</div>
                                    </div>
                                    <div className="col-details prod-text">{row.prod}</div>
                                    <span className="col-hist-qty">{row.qty}</span>
                                    <span className="col-date">{row.date}</span>
                                    <div className="col-status">
                                        <button
                                            type="button"
                                            className={`status-pill ${row.statusClass}`}
                                            onClick={() => handleToggleHistoryStatus(row.id)}
                                            title="Click to toggle status"
                                        >
                                            {row.status}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

export default Returns;